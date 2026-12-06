import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync } from 'node:fs'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test } from 'node:test'
import {
  beginChatGPTSubLogin,
  buildCodexAuthorizeUrl,
  CHATGPT_SUB_AUTH_FILE,
  CODEX_CLIENT_ID,
  CODEX_IMAGE_EDIT_URL,
  CODEX_IMAGE_MODEL,
  CODEX_IMAGE_URL,
  CODEX_REDIRECT_URI,
  CODEX_TOKEN,
  codexIdentityHeaders,
  createPkce,
  decodeJwtPayload,
  disposeChatGPTSubLogin,
  ensureFreshChatGPTSubAuth,
  extractChatGPTAccountId,
  extractEmailFromToken,
  logoutChatGPTSub,
  readChatGPTSubBlob,
  readChatGPTSubStatus,
  redactChatGPTSubSecrets,
  saveChatGPTSubBlob,
  testChatGPTSubConnection,
} from '../src/chatgpt-sub.js'
import { generateChatGPTSubCover, generateCoverImage } from '../src/cover.js'
import { hasImageProviderAuth, readPublicSettings, updateSettings } from '../src/settings.js'
import { PNG } from 'pngjs'

function fakeJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.sig`
}

afterEach(async () => {
  await disposeChatGPTSubLogin()
})

test('createPkce & buildCodexAuthorizeUrl 生成符合 Codex OAuth 规范的授权链接', () => {
  const pkce = createPkce()
  assert.ok(pkce.verifier.length >= 40)
  assert.ok(pkce.challenge.length >= 40)
  assert.ok(pkce.state.length >= 20)
  assert.notEqual(pkce.verifier, pkce.challenge)

  const url = new URL(buildCodexAuthorizeUrl(pkce))
  assert.equal(url.origin + url.pathname, 'https://auth.openai.com/oauth/authorize')
  assert.equal(url.searchParams.get('response_type'), 'code')
  assert.equal(url.searchParams.get('client_id'), CODEX_CLIENT_ID)
  assert.equal(url.searchParams.get('redirect_uri'), CODEX_REDIRECT_URI)
  assert.equal(url.searchParams.get('code_challenge'), pkce.challenge)
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
  assert.equal(url.searchParams.get('state'), pkce.state)
  assert.equal(url.searchParams.get('id_token_add_organizations'), 'true')
  assert.equal(url.searchParams.get('codex_cli_simplified_flow'), 'true')
  assert.equal(url.searchParams.get('originator'), 'codex_cli_rs')
  assert.match(url.searchParams.get('scope') ?? '', /offline_access/)
})

test('JWT 解析：支持顶层、嵌套 auth claim 与 organizations[0].id 提取 accountId 与 email', () => {
  assert.equal(decodeJwtPayload('not-a-jwt'), null)
  const topToken = fakeJwt({ chatgpt_account_id: 'acct-top', email: 'top@example.com' })
  assert.equal(extractChatGPTAccountId(topToken), 'acct-top')
  assert.equal(extractEmailFromToken(topToken), 'top@example.com')

  const nestedToken = fakeJwt({
    'https://api.openai.com/auth': { chatgpt_account_id: 'acct-nested' },
    preferred_username: 'pref@example.com',
  })
  assert.equal(extractChatGPTAccountId(nestedToken), 'acct-nested')
  assert.equal(extractEmailFromToken(nestedToken), 'pref@example.com')

  const orgToken = fakeJwt({ organizations: [{ id: 'org-123' }] })
  assert.equal(extractChatGPTAccountId(orgToken), 'org-123')
})

test('OAuth 回环登录：换码保存 0600 独立凭证、拒绝错误 state 且不改写 settings.json', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ws-chatgpt-sub-login-'))
  await updateSettings(root, { coverProvider: 'ark', arkKey: 'ark-secret-keep' })

  const idToken = fakeJwt({
    email: 'writer@example.com',
    'https://api.openai.com/auth': { chatgpt_account_id: 'acct-xyz' },
  })
  const tokenCalls = []
  const fetchImpl = async (url, init) => {
    tokenCalls.push({ url, init })
    const params = new URLSearchParams(init.body)
    assert.equal(url, CODEX_TOKEN)
    assert.equal(params.get('grant_type'), 'authorization_code')
    assert.equal(params.get('client_id'), CODEX_CLIENT_ID)
    assert.equal(params.get('code'), 'auth-code-123')
    assert.ok((params.get('code_verifier') ?? '').length >= 40)
    return Response.json({
      access_token: 'access-tok-abc',
      refresh_token: 'refresh-tok-def',
      id_token: idToken,
      expires_in: 3600,
    })
  }

  const started = await beginChatGPTSubLogin(root, {
    redirectUri: 'http://127.0.0.1:0/auth/callback',
    fetchImpl,
  })
  assert.ok(started.port > 0)
  const authUrl = new URL(started.url)
  const state = authUrl.searchParams.get('state')
  assert.equal(authUrl.searchParams.get('redirect_uri'), `http://127.0.0.1:${started.port}/auth/callback`)

  // 错误 state 被拒绝，但回环完成后需要重新发起或返回失败页
  const badRes = await fetch(`http://127.0.0.1:${started.port}/auth/callback?code=bad&state=wrong-state`)
  assert.equal(badRes.status, 200)
  const badHtml = await badRes.text()
  assert.match(badHtml, /登录失败/)
  assert.equal(await readChatGPTSubBlob(root), null)

  // 重新发起并正常回调
  const second = await beginChatGPTSubLogin(root, {
    redirectUri: 'http://127.0.0.1:0/auth/callback',
    fetchImpl,
  })
  const secondState = new URL(second.url).searchParams.get('state')
  const okRes = await fetch(`http://127.0.0.1:${second.port}/auth/callback?code=auth-code-123&state=${encodeURIComponent(secondState)}`)
  assert.equal(okRes.status, 200)
  const okHtml = await okRes.text()
  assert.match(okHtml, /登录成功/)
  assert.match(okHtml, /writer@example\.com/)
  await second.done

  assert.equal(tokenCalls.length, 1)
  const status = await readChatGPTSubStatus(root)
  assert.deepEqual(status, { loggedIn: true, email: 'writer@example.com' })

  const blob = await readChatGPTSubBlob(root)
  assert.equal(blob.accessToken, 'access-tok-abc')
  assert.equal(blob.refreshToken, 'refresh-tok-def')
  assert.equal(blob.accountId, 'acct-xyz')
  assert.equal(blob.email, 'writer@example.com')

  const fileMode = (await stat(join(root, CHATGPT_SUB_AUTH_FILE))).mode & 0o777
  assert.equal(fileMode, 0o600)

  const rawSettings = JSON.parse(await readFile(join(root, 'settings.json'), 'utf8'))
  assert.equal(rawSettings.image.provider, 'ark')
  assert.equal(rawSettings.image.ark.key, 'ark-secret-keep')

  const headers = codexIdentityHeaders(blob)
  assert.equal(headers.authorization, 'Bearer access-tok-abc')
  assert.equal(headers['chatgpt-account-id'], 'acct-xyz')
  assert.equal(headers.originator, 'codex_cli_rs')
})

test('回环端口冲突处理：同进程重复点击登录自动替换旧监听，外部进程占用时返回清晰中文报错', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ws-chatgpt-sub-port-'))
  const first = await beginChatGPTSubLogin(root, { redirectUri: 'http://127.0.0.1:0/auth/callback' })
  const port = first.port

  // 同进程重复点击同一端口：自动关闭旧监听后重新绑定成功
  const second = await beginChatGPTSubLogin(root, { redirectUri: `http://127.0.0.1:${port}/auth/callback` })
  assert.equal(second.port, port)
  await disposeChatGPTSubLogin()

  // 外部服务器占用端口：清晰中文报错，不挂起
  const blocker = http.createServer((_req, res) => { res.end('busy') })
  await new Promise(resolve => blocker.listen(0, resolve))
  const busyPort = blocker.address().port
  try {
    await assert.rejects(
      beginChatGPTSubLogin(root, { redirectUri: `http://127.0.0.1:${busyPort}/auth/callback` }),
      err => err.status === 409 && new RegExp(`端口 ${busyPort}`).test(err.message),
    )
  } finally {
    await new Promise(resolve => blocker.close(resolve))
  }
})

test('并发刷新单飞：多个请求同时发现令牌过期时仅刷新一次并保留轮换后的 refreshToken', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ws-chatgpt-sub-refresh-'))
  await saveChatGPTSubBlob(root, {
    accessToken: 'old-access',
    refreshToken: 'old-refresh',
    expiresAt: Date.now() - 5000,
    email: 'keep@example.com',
    label: 'keep@example.com',
    accountId: 'acct-keep',
  })

  let refreshCount = 0
  const fetchImpl = async (url, init) => {
    refreshCount++
    assert.equal(url, CODEX_TOKEN)
    const params = new URLSearchParams(init.body)
    assert.equal(params.get('grant_type'), 'refresh_token')
    assert.equal(params.get('refresh_token'), 'old-refresh')
    await new Promise(resolve => setTimeout(resolve, 30))
    return Response.json({
      access_token: 'new-access',
      refresh_token: 'new-refresh',
      expires_in: 7200,
    })
  }

  const results = await Promise.all([
    ensureFreshChatGPTSubAuth(root, { fetchImpl }),
    ensureFreshChatGPTSubAuth(root, { fetchImpl }),
    ensureFreshChatGPTSubAuth(root, { fetchImpl }),
  ])
  assert.equal(refreshCount, 1)
  for (const r of results) {
    assert.equal(r.accessToken, 'new-access')
    assert.equal(r.refreshToken, 'new-refresh')
    assert.equal(r.accountId, 'acct-keep')
    assert.equal(r.email, 'keep@example.com')
  }

  // 再次刷新且服务端省略 refresh_token 时，保留原有 refreshToken
  await saveChatGPTSubBlob(root, {
    accessToken: 'expiring-access',
    refreshToken: 'stay-refresh',
    expiresAt: Date.now() + 10_000, // 在 60s skew 内
    email: 'keep@example.com',
    label: 'keep@example.com',
    accountId: 'acct-keep',
  })
  const kept = await ensureFreshChatGPTSubAuth(root, {
    fetchImpl: async () => Response.json({ access_token: 'newer-access', expires_in: 3600 }),
  })
  assert.equal(kept.accessToken, 'newer-access')
  assert.equal(kept.refreshToken, 'stay-refresh')
})

test('损坏凭证安全降级、纯本地测试连接、退出登录与 hasImageProviderAuth', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ws-chatgpt-sub-corrupt-'))
  await writeFile(join(root, CHATGPT_SUB_AUTH_FILE), '{broken-json', 'utf8')
  assert.equal(await readChatGPTSubBlob(root), null)
  assert.deepEqual(await readChatGPTSubStatus(root), { loggedIn: false, email: '' })
  assert.equal(await hasImageProviderAuth(root, { coverProvider: 'chatgpt-sub' }), false)
  await assert.rejects(testChatGPTSubConnection(root), err => err.status === 400 && /登录 ChatGPT 订阅账号/.test(err.message))

  const pubBefore = await readPublicSettings(root)
  assert.equal(pubBefore.chatgptSubLoggedIn, false)
  assert.equal(pubBefore.chatgptSubEmail, '')

  await saveChatGPTSubBlob(root, {
    accessToken: 'tok-live',
    refreshToken: 'ref-live',
    expiresAt: Date.now() + 3600_000,
    email: 'ok@example.com',
    label: 'ok@example.com',
    accountId: 'acct-1',
  })
  assert.equal(await hasImageProviderAuth(root, { coverProvider: 'chatgpt-sub' }), true)
  const testRes = await testChatGPTSubConnection(root)
  assert.deepEqual(testRes, { ok: true, email: 'ok@example.com' })

  const pubAfter = await readPublicSettings(root)
  assert.equal(pubAfter.chatgptSubLoggedIn, true)
  assert.equal(pubAfter.chatgptSubEmail, 'ok@example.com')
  assert.ok(!JSON.stringify(pubAfter).includes('tok-live'))
  assert.ok(!JSON.stringify(pubAfter).includes('ref-live'))

  const redacted = redactChatGPTSubSecrets('err tok-live ref-live acct-1 ok@example.com', {
    accessToken: 'tok-live',
    refreshToken: 'ref-live',
    accountId: 'acct-1',
    email: 'ok@example.com',
  })
  assert.ok(!redacted.includes('tok-live'))
  assert.ok(!redacted.includes('ref-live'))
  assert.ok(!redacted.includes('acct-1'))
  assert.ok(!redacted.includes('ok@example.com'))

  await logoutChatGPTSub(root)
  assert.deepEqual(await readChatGPTSubStatus(root), { loggedIn: false, email: '' })
  assert.equal(await hasImageProviderAuth(root, { coverProvider: 'chatgpt-sub' }), false)
})

function makePng(width, height) {
  const png = new PNG({ width, height })
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = 240
    png.data[i + 1] = 180
    png.data[i + 2] = 120
    png.data[i + 3] = 255
  }
  return PNG.sync.write(png)
}

test('ChatGPT 订阅生图：文生图、16:9 插图、参考图 edits（data URL 与 HTTPS）、格式转换及错误脱敏', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ws-chatgpt-sub-gen-'))
  await saveChatGPTSubBlob(root, {
    accessToken: 'tok-secret-111',
    refreshToken: 'ref-secret-222',
    expiresAt: Date.now() + 3600_000,
    email: 'creator@example.com',
    label: 'creator@example.com',
    accountId: 'acct-secret-333',
  })

  const png = makePng(94, 40)
  const calls = []
  const okFetch = async (url, init) => {
    calls.push({ url, init })
    if (url === 'https://example.com/ref.png') {
      return new Response(png, { status: 200, headers: { 'content-type': 'image/png' } })
    }
    return Response.json({ data: [{ b64_json: png.toString('base64') }] })
  }

  // 1. 封面文生图 + JPEG 转码
  const outJpeg = await generateCoverImage('chatgpt-sub', '画一张公众号封面', {
    storeRoot: root,
    format: 'jpeg',
    resolution: '2K',
    subject: '封面',
  }, okFetch)
  assert.equal(outJpeg.toString('hex', 0, 3), 'ffd8ff')
  assert.equal(calls[0].url, CODEX_IMAGE_URL)
  assert.equal(calls[0].init.headers.authorization, 'Bearer tok-secret-111')
  assert.equal(calls[0].init.headers['chatgpt-account-id'], 'acct-secret-333')
  assert.equal(calls[0].init.headers.originator, 'codex_cli_rs')
  const coverBody = JSON.parse(calls[0].init.body)
  assert.equal(coverBody.model, CODEX_IMAGE_MODEL)
  assert.equal(coverBody.size, '1536x1024')
  assert.match(coverBody.prompt, /47:20/)
  assert.equal(coverBody.images, undefined)

  // 2. 正文插图（2048x1152 -> 16:9 提示词比例，size 仍传 1536x1024）
  const outInline = await generateChatGPTSubCover('架构示意图', {
    storeRoot: root,
    format: 'png',
    size: '2048x1152',
    subject: '插图',
  }, okFetch)
  assert.equal(outInline.toString('hex', 0, 8), '89504e470d0a1a0a')
  const inlineBody = JSON.parse(calls[1].init.body)
  assert.equal(inlineBody.size, '1536x1024')
  assert.match(inlineBody.prompt, /16:9/)

  // 3. 带 data URL 参考图走 CODEX_IMAGE_EDIT_URL
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`
  await generateChatGPTSubCover('按风格出图', {
    storeRoot: root,
    format: 'png',
    referenceImage: dataUrl,
  }, okFetch)
  assert.equal(calls[2].url, CODEX_IMAGE_EDIT_URL)
  const editBody = JSON.parse(calls[2].init.body)
  assert.deepEqual(editBody.images, [{ image_url: dataUrl }])

  // 4. 带 HTTPS 参考图自动下载并转为 data URL 传给 CODEX_IMAGE_EDIT_URL
  await generateChatGPTSubCover('按人物出图', {
    storeRoot: root,
    format: 'png',
    referenceImage: 'https://example.com/ref.png',
  }, okFetch)
  assert.equal(calls[3].url, 'https://example.com/ref.png')
  assert.equal(calls[4].url, CODEX_IMAGE_EDIT_URL)
  assert.deepEqual(JSON.parse(calls[4].init.body).images, [{ image_url: dataUrl }])

  // 5. 错误映射与敏感信息脱敏（Review Focus #4）
  const errReply = (status, body) => async () => Response.json(body, { status })
  await assert.rejects(
    generateChatGPTSubCover('p', { storeRoot: root }, errReply(401, { error: { message: 'token expired' } })),
    /ChatGPT 订阅授权已失效.*重新登录/,
  )
  await assert.rejects(
    generateChatGPTSubCover('p', { storeRoot: root }, errReply(429, { error: { code: 'rate_limit_exceeded' } })),
    /频率|限流|额度/,
  )
  await assert.rejects(
    generateChatGPTSubCover('p', { storeRoot: root }, errReply(400, { error: { code: 'content_policy_violation' } })),
    /内容安全审核/,
  )
  await assert.rejects(
    generateChatGPTSubCover('p', { storeRoot: root }, errReply(500, {
      error: { message: 'boom tok-secret-111 ref-secret-222 acct-secret-333 creator@example.com' },
    })),
    err => /HTTP 500/.test(err.message)
      && !err.message.includes('tok-secret-111')
      && !err.message.includes('ref-secret-222')
      && !err.message.includes('acct-secret-333')
      && !err.message.includes('creator@example.com'),
  )
})
