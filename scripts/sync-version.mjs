#!/usr/bin/env node
// 将 package.json 的版本号同步到 .antigravity-plugin/plugin.json（由 npm version 生命周期自动调用）。
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const pkgPath = join(ROOT, 'package.json')
const pluginPath = join(ROOT, '.antigravity-plugin', 'plugin.json')

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
const plugin = JSON.parse(readFileSync(pluginPath, 'utf8'))

if (!pkg.version || typeof pkg.version !== 'string') {
  throw new Error('package.json is missing a valid version string')
}

if (plugin.version !== pkg.version) {
  plugin.version = pkg.version
  writeFileSync(pluginPath, JSON.stringify(plugin, null, 2) + '\n', 'utf8')
  console.log(`Synced .antigravity-plugin/plugin.json -> ${pkg.version}`)
} else {
  console.log(`.antigravity-plugin/plugin.json already at ${pkg.version}`)
}
