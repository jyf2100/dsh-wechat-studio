// 基于实测高水准样例提炼的小红书内置视觉 Design Kit：
// 将强模型的高级排版原语沉淀为内置 CSS 类（定义在 client/xhs-card-html.js）+ 精简结构范例，
// 让弱模型也能稳定复现出版级排版质感，同时大幅减少单页 CSS 体积、避免超预算回退。

export const XHS_STYLE_KITS = [
  {
    id: 'alpine',
    name: '瑞士山岳海报',
    pattern: /瑞士山岳|山岳铁路|alpine railway/i,
    guidance: [
      '以输入 alpineReference 中对应 kind 的 HTML、SVG 与 CSS 为构图基准。沿用雪峰、路线、车厢和版心比例，使用当前页原文替换文案槽。条目按内容增减，图片槽仅使用本篇真实图片，无图时收起图框。',
      '【严格结构契约】每一页根元素都必须保留 ap-layout 类，且必须原样保留 alpineReference 中对应 kind 的类名前缀（cover 用 p1-*、list 用 p2-*、steps 用 p3-*、metrics 用 p4-*、quote 用 p5-*、grid 用 p6-*、end 用 p7-*、compare 用 p8-*），严禁按当前页码改名。全部参考样式已内置，默认不输出 <xhs-page-style>（留空即可），把输出预算留给完整的 <xhs-card>，避免截断。无原图用 noImage 对应布局。',
      '【主题联动配色】天空用 var(--alpine-sky)、雪峰用 var(--alpine-blue)、远山用 var(--alpine-far)、缆车线与站点圆点用 var(--alpine-rail) / var(--cable-red)，严禁硬编码十六进制色值或背景色，确保用户在右侧切换配色主题时全套即时联动。补充布局可用 .alpine-landscape 在正常文档流中绘制山脊。',
      '【封面与对比度红线】封面（cover）严禁插入文章截图或悬浮图框，保持纯山岳缆车海报构图；米白天空区文字必须用深墨色或朱红色（严禁白字落浅底），深蓝山体区文字必须用纯白 #FFFFFF（严禁深字落深山）；跨山脊边界的标签必须带不透明浅底胶囊；尾页所有正文与页脚 CTA 必须排在底部山脉上方的天空区，不压进深色山体。',
      '封面与尾页使用宽幅山景。总览按文章实际章节布置站点。案例页优先放大原文截图，仅在步骤下方呼应路线。数据页突出一个真实数字，山体缩到角落。',
      '容量：封面标题两行分别最多10、8字；眉标8字一行、图注24字两行。列表3–4站，每站名6字、说明18字两行；步骤3步，每步标题6字、说明24字两行；对照每栏标题8字、描述32字三行；主指标前后值各最多6个字符，公用单位最多4个字符，较长数字按原文精度换算或另起行，预留右侧山体；下方数据最多3行，每项说明20字；引语32字三行；矩阵最多4格，每格标题8字、说明24字；尾页3–4条，每条14字一行。长稿先提炼。封面山体占50%–65%，内页15%–30%，数据页仅角落。',
      '引语页突出原句；总结清单用自然行高，分隔线随内容排在行后。正文、图注与页脚独立于山体，留足底边。',
      '【纵向满度控制】内容页（list / metrics / steps / compare）严禁下半张出现超过 25% 的大块纯色空洞：条目说明要写足 1–2 行实测细节（不要只写三四个字的短语），若截图偏扁或条目仅 3–4 条，应适当拉大行距、补充底部实测批注条或让主区垂直居中舒展，确保画面上下均衡。',
    ].join('\n'),
  },
  {
    id: 'newyorker',
    name: '复古科技报纸 / 纽约客专栏',
    pattern: /纽约客|复古.*报纸|苹果印刷|特稿|专栏/i,
    guidance: [
      '# 内置风格原语包（复古科技报纸 / 纽约客专栏，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.ny-masthead（顶部粗+细双线刊头，放 3 段等宽元信息）、.ny-kicker（强调色眉标）、.ny-serif-title（衬线大标题）、.ny-pullquote（底边强调线拉出引言）、.ny-dropcap（首字下沉，用于正文首字）、.ny-cols（竖线不对称分栏，子列用 .ny-col）、.ny-fig（带 FIG 1.0 图注的截图框）、.ny-ledger（横向比例对比条）、.ny-endmark（杂志结语方块 ■）。',
      '- 结构范例（每页请变换分栏比例与组件组合，避免雷同）：',
      '  <div class="cd-header"><div class="ny-masthead"><span>FIELD DISPATCH</span><span>SEC 01</span><span>PAGE 01 / 07</span></div></div>',
      '  <div class="cd-main"><div class="ny-kicker">FEATURE ESSAY</div><h1 class="ny-serif-title">核心标题</h1><div class="ny-cols"><div class="ny-col"><span class="ny-dropcap">首</span><p>正文展开…</p></div><div class="ny-col"><blockquote class="ny-pullquote">核心金句</blockquote></div></div></div>',
      '  <div class="cd-footer"><span>专栏实测</span><span class="ny-endmark">■</span></div>',
      '- 防溢出红线：单页正文总字数克制精炼，预留底部 ≥ 64px 安全区，严禁底部文字与 .cd-footer 重叠。',
    ].join('\n'),
  },
  {
    id: 'swiss',
    name: '瑞士大字报 + 荧光笔批注',
    pattern: /瑞士.*荧光笔|瑞士海报|大字报|荧光笔批注/i,
    guidance: [
      '# 内置风格原语包（瑞士大字报 + 荧光笔批注，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.sw-heavy-rule（3px 粗黑分割线）、.sw-rule（1px 细分割线）、.sw-anchor（巨型数字/比例视觉锚点，如 03 / 20s→14s / 8:2）、.hl-mark（荧光笔涂抹高亮底色，包住关键短词）、.sw-grid（开放式无边框双栏，子项用 .sw-cell）、.sw-note（底部浅色便签批注条，带左侧强调色竖线）。',
      '- 视觉要求：每页只保留 1 个超大 .sw-anchor 或巨型标题作为第一视觉焦点，其余条目用开放式细线排版，配合 1–2 处 .hl-mark 荧光笔高亮或内联 SVG 椭圆圈画；绝不堆砌圆角白卡片。',
      '- 结构范例：<div class="cd-main"><div class="sw-anchor">03</div><h2 class="cd-title">只填 <span class="hl-mark">3 项</span> 就能跑</h2><hr class="sw-heavy-rule" /><div class="sw-grid"><div class="sw-cell">...</div></div><div class="sw-note">实测批注…</div></div>',
      '- 防溢出红线：保持大幅呼吸留白，底部预留 ≥ 64px 安全区，严禁正文压住页脚。',
    ].join('\n'),
  },
  {
    id: 'monocle',
    name: 'Monocle 日系深度杂志',
    pattern: /monocle|知日|日系.*杂志|暖纸/i,
    guidance: [
      '# 内置风格原语包（Monocle 日系深度杂志，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.mo-issue-bar（极细等宽刊号顶栏）、.mo-giant-num（右上角超大淡色衬线页码，如 01–07）、.mo-body-with-rail（左侧竖排眉批 .mo-rail + 右侧主内容区）、.mo-split（不对称 1:2 编辑部双栏）、.mo-hairline-item（无边框上下细线条目）、.mo-letter-end（浅暖纸编者按/书信尾页容器）。',
      '- 视觉要求：大面积暖纸留白、粗细反差强烈的衬线标题 + 清爽无衬线正文，用 1px 细分割线和 .mo-giant-num 取代方框；尾页用 .mo-letter-end 浅色收尾，绝不用黑底。',
      '- 防溢出红线：单页留白占比 ≥ 30%，底部预留 ≥ 64px 安全区，严禁文字贴边或重叠页脚。',
    ].join('\n'),
  },
  {
    id: 'manual',
    name: '工业工具说明书',
    pattern: /工业.*说明书|工具说明书|规格参数/i,
    guidance: [
      '# 内置风格原语包（工业工具说明书，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.ind-tag（深色规格标签如 UNIT 01）、.ind-tag-accent（主色标签）、.ind-tag-tint（浅底标签）、.ind-giant-num（巨型工业编号如 01 / 01.B / 2.0 / 80%）、.ind-io-bar（深色三栏 INPUT / PROCESS / OUTPUT 规格条）、.ind-spec-row（细线规格参数行）、.ind-tear-note（底部虚线撕纸备忘条）。',
      '- 视觉要求：顶部用 .ind-tag + 等宽编号拉齐说明书秩序感，中部用 .ind-giant-num + .ind-io-bar 建立工程可读性，信息精简避免小字拥挤。',
      '- 防溢出红线：正文清晰易读（≥ 22px），底部预留 ≥ 64px 安全区，严禁内容溢出页脚。',
    ].join('\n'),
  },
  {
    id: 'notebook',
    name: '红笔手账备课本',
    pattern: /手账|备课本|红笔.*批注|笔记线条/i,
    guidance: [
      '# 内置风格原语包（红笔手账备课本，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.nb-paper（横线笔记本底纹 + 左侧装订竖线，套在主容器上）、.nb-margin-tag（笔记本页眉小标签）、.nb-stamp（双线印章角标）、.nb-tape-note（微倾提醒便签贴纸）、.nb-highlight（手账荧光笔底纹）、.nb-check-item（☑ 勾选清单行）。',
      '- 视觉要求：以开放式横线纸面排版为主，用 .nb-tape-note 微倾便签与 1–2 处内联 SVG 手绘圈画制造重点批注感，绝不用死板四宫格方框；尾页用浅色手账归档 + 勾选清单收尾。',
      '- 防溢出红线：预留左侧装订边距与底部 ≥ 64px 安全区，严禁便签遮挡正文或页脚。',
    ].join('\n'),
  },
  {
    id: 'vinyl',
    name: '黑胶唱片 × 潮流 Zine',
    pattern: /黑胶|唱片|vinyl|潮流.*zine|拼贴/i,
    guidance: [
      '# 内置风格原语包（黑胶唱片 × 潮流 Zine，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.vn-wm（右上角 200px 巨型极淡背景页码水印）、.vn-sticker（微倾 -2.4° 高饱和撞色贴纸，如 SIDE A · TRACK 01 / INSERT · TAPE / LOUDNESS DATA / LAST TRACK）、.vn-ribbon（微倾 -1.8° 全宽撞色斜切色带）、.vn-tape（微倾半透明虚线胶带）、.vn-polaroid（微倾 -1.5° 拍立得厚白相框，底部宽白边放图注）、.vn-eq（5 柱音频均衡器，内放 5 个 <i>）、.vn-bar-row / .vn-bar-track / .vn-bar-fill（红/黑/浅粉三色「LOUDNESS DATA 响度能量条」，.is-dark 黑条、.is-soft 浅色条）、.vn-spec-strip（底部深黑三栏 TRACK A / B / C 规格栏）、.vn-dark-top（深黑半幅封面/尾页顶栏）、.vn-track（黑胶曲目单细线清单行）。',
      '- 封面铁律：全深黑底，左侧放超大跨行粗体标题（≥ 84px）配微倾 .vn-sticker，右上角放半露在画布边缘的大号内联 SVG 黑胶唱片（同心沟槽 + var(--xhs-accent) 中心圆标）与标题形成对角张力，绝不留大片空黑；底部配音频声波折线 SVG。',
      '- 数据/实测页铁律（LOUDNESS DATA）：用 .vn-sticker("LOUDNESS DATA") + .vn-eq 开篇，主体用 3 组 .vn-bar-row（交替使用红色 .vn-bar-fill、纯黑 .is-dark、浅粉 .is-soft 响度能量条，条内直接标核心数字）+ .vn-ribbon 斜切结论红带 + .vn-spec-strip 底部深黑三栏（TRACK A / B / C），绝不画普通四宫格白卡片。',
      '- 尾页铁律：上半 .vn-dark-top 深黑（半露黑胶 SVG 压在黑白交界线上）+ 下半 .vn-track 细线 Tracklist 行动曲目单 + 撞色行动按钮。',
      '- 防溢出红线：单页 CSS 保持精简（优先直接用 .vn-* 内置类），斜切与微倾元素预留左右边距，底部预留 ≥ 64px 安全区。',
    ].join('\n'),
  },
]

export const XHS_DESIGN_STYLE_OPTIONS = Object.freeze([
  {
    id: 'auto',
    label: '自由发挥',
    tagline: 'AI 按文章题材定制',
    designPrompt: '',
  },
  {
    id: 'swiss',
    label: '瑞士大字报 + 荧光笔',
    tagline: '巨型锚点 · 荧光笔圈注',
    designPrompt: '瑞士海报网格 × 编辑部荧光笔批注：每页只保留 1 个超大视觉锚点（巨型数字、超大关键词或对比结论），其余信息用开放式无边框条列自然展开；用内联 SVG 手绘荧光笔下划线、圆圈标注和极简箭头引导视线，绝不堆砌圆角白卡片和假仪表盘标签；尾页用浅色便签纸风格收尾。',
  },
  {
    id: 'newyorker',
    label: '复古科技报纸 / 纽约客',
    tagline: '双线刊头 · 首字下沉 · 分栏',
    designPrompt: '像《纽约客》特稿混搭早期苹果印刷广告：报纸分栏细线、顶部刊头日期与栏号、大幅呼吸留白、重点句用大号拉出引言（Pull Quote）加粗下划线强调；数据用极简横向条形图而非仪表盘方块；整体克制冷静、图文疏朗，尾页用「专栏结语 + 行动建议」浅底双栏收束。',
  },
  {
    id: 'monocle',
    label: 'Monocle 日系杂志',
    tagline: '暖纸留白 · 竖排眉批 · 大页码',
    designPrompt: '像《Monocle》或《知日》编辑部专题：大面积暖纸留白、粗细反差强烈的衬线标题与无衬线正文、用极细 1px 分割线和超大淡色页码取代圆角方框；穿插左侧竖排小字眉批、非对称 1:2 栏宽和极简内联 SVG 比例条；尾页用浅暖纸「编者按 / 书信」式收尾，绝不用黑底。',
  },
  {
    id: 'manual',
    label: '工业工具说明书',
    tagline: 'UNIT 标签 · 巨型编号 · I/O',
    designPrompt: '工业工具说明书风：巨型步骤编号、醒目标签、输入输出公式与规格参数栏',
  },
  {
    id: 'notebook',
    label: '红笔手账备课本',
    tagline: '横线稿纸 · 微倾便签 · 勾选单',
    designPrompt: '手账备课本风：笔记线条质感、圈画重点批注、微倾提醒便签与步骤清单',
  },
  {
    id: 'tech',
    label: '工程实测报告',
    tagline: '终端日志 · 比例条 · 实测账本',
    designPrompt: '工程实测报告风：对照表、指标仪表盘、代码终端窗与紧凑 Bento 矩阵',
  },
  {
    id: 'editorial',
    label: '编辑部杂志画报',
    tagline: '衬线大标题 · 留白金句',
    designPrompt: '杂志画报风：克制留白、衬线大标题、不对称双栏与大号金句页',
  },
  {
    id: 'vinyl',
    label: '黑胶唱片 × 潮流 Zine',
    tagline: '黑胶装置 · 响度能量条 · 拍立得',
    designPrompt: '独立黑胶唱片封套 × 东京潮流 Zine 拼贴风格：封面全深黑底，左侧超大跨行粗体标题（≥84px）与右上角半露大黑胶唱片 SVG 形成对角张力、配微倾贴纸（SIDE A · TRACK 01）与声波线，不留大片空黑；数据实测页用 LOUDNESS DATA 贴纸 + 5 柱均衡器 + 红/黑/浅粉三色横向响度能量条 + 斜切结论红带 + 底部深黑三栏 TRACK 规格条；其余内页配 200px 淡编号水印、微倾拍立得实测图框与斜切撞色带；尾页上下黑白拼接（半露黑胶压交界线）配细线 Tracklist 曲目单，绝不用普通圆角白卡片。',
  },
  {
    id: 'alpine',
    label: '瑞士山岳海报',
    tagline: '暖米天空 · 钴蓝雪峰 · 朱红缆车',
    designPrompt: '瑞士山岳海报，复古山岳铁路风格。暖米白海报纸天空、钴蓝锯齿雪峰、朱红缆车线与站点圆点，配深墨色粗体中文。封面大标题排在左上留白，山脊由左下向右上延伸。总览以站点串联章节，案例页突出原文截图，数据页放大关键数字；结语回到山顶，标题与清单排在天空区域。',
  },
])

export function resolveXhsDesignPromptOption(styleId = '', customDesignPrompt = '') {
  const cleanId = String(styleId || '').trim().toLowerCase()
  const cleanCustom = String(customDesignPrompt || '').trim()
  if (cleanId) {
    const matched = XHS_DESIGN_STYLE_OPTIONS.find(item => item.id === cleanId)
    if (!matched) {
      const validIds = XHS_DESIGN_STYLE_OPTIONS.map(item => item.id).join(', ')
      return { ok: false, error: `不支持的小红书设计风格：${styleId}（可选：${validIds}）` }
    }
    const combined = [matched.designPrompt, cleanCustom].filter(Boolean).join('\n')
    return { ok: true, style: matched, designPrompt: combined }
  }
  return { ok: true, style: XHS_DESIGN_STYLE_OPTIONS[0], designPrompt: cleanCustom }
}

export function resolveXhsStyleKit(designPrompt = '', artDirection = null) {
  const haystack = [
    String(designPrompt || ''),
    String(artDirection?.genre || ''),
    String(artDirection?.visualLanguage || ''),
  ].filter(Boolean).join(' ')
  if (!haystack) return null
  return XHS_STYLE_KITS.find(kit => kit.pattern.test(haystack)) ?? null
}
