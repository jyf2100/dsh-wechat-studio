// 基于实测高水准样例提炼的小红书内置视觉 Design Kit：
// 将强模型的高级排版原语沉淀为内置 CSS 类（定义在 client/xhs-card-html.js）+ 精简结构范例 + 专属纸面与主色默认参数，
// 让 9 套预设风格在骨架、肌理、边框语言与纸张色温上彻底拉开辨识度，同时保留一键切换全局配色主题的能力。

export const XHS_STYLE_KITS = [
  {
    id: 'alpine',
    name: '瑞士山岳海报',
    pattern: /瑞士山岳|山岳铁路|alpine railway/i,
    defaultTweaks: {
      preset: 'tech',
      surface: '#F4EEDF',
      cardBg: '#FCF9F2',
      accent: '#D94826',
      radius: 6,
      font: 'noto',
    },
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
    pattern: /纽约客|new\s*yorker|复古.*报纸|苹果印刷|报纸分栏/i,
    defaultTweaks: {
      preset: 'editorial',
      surface: '#F5F0E6',
      cardBg: '#FAF7F0',
      accent: '#9E2A2B',
      radius: 2,
      font: 'serif',
    },
    guidance: [
      '# 内置风格原语包（复古科技报纸 / 纽约客专栏，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.ny-masthead（顶部粗+细双线报头，放 3 段等宽刊期元信息）、.ny-kicker（暗红强调眉标）、.ny-serif-title（高反差衬线大标题）、.ny-pullquote（上下细线或底边粗线拉出引言）、.ny-dropcap（首字下沉，用于正文首段首字）、.ny-cols（竖线分割报纸双栏，子列用 .ny-col）、.ny-fig（细黑框报刊插图 + .ny-fig-cap 等宽 FIG 图注）、.ny-ledger（极简横向油墨比例条）、.ny-endmark（杂志结语方块 ■）。',
      '- 媒介骨架铁律：每一页都要像一版真正的印刷大报局部——必须有 .ny-masthead 双线报头、竖线分栏（.ny-cols）或首字下沉（.ny-dropcap）叙事段落，数据用 .ny-ledger 横向油墨条；禁止排成现代互联网 App 的 01/02/03/04 等距条列清单，禁止圆角卡片与红黄绿假窗口框。',
      '- 结构范例（每页请变换分栏比例与组件组合，避免雷同）：',
      '  <div class="cd-header"><div class="ny-masthead"><span>THE DISPATCH</span><span>VOL. 02</span><span>PAGE 01 / 07</span></div></div>',
      '  <div class="cd-main"><div class="ny-kicker">REPORTAGE</div><h1 class="ny-serif-title">核心标题</h1><div class="ny-cols"><div class="ny-col"><p><span class="ny-dropcap">首</span>段文字自然展开…</p></div><div class="ny-col"><blockquote class="ny-pullquote">核心金句</blockquote></div></div></div>',
      '  <div class="cd-footer"><span>印刷复盘专刊</span><span class="ny-endmark">■</span></div>',
      '- 防溢出红线：单页正文总字数克制精炼，预留底部 ≥ 64px 安全区，严禁底部文字与 .cd-footer 重叠。',
    ].join('\n'),
  },
  {
    id: 'swiss',
    name: '瑞士大字报 + 荧光笔批注',
    pattern: /瑞士.*荧光笔|瑞士海报|大字报|荧光笔批注/i,
    defaultTweaks: {
      preset: 'bold',
      surface: '#FAFAFA',
      cardBg: '#FFFFFF',
      accent: '#E03131',
      radius: 0,
      font: 'noto',
    },
    guidance: [
      '# 内置风格原语包（瑞士大字报 + 荧光笔批注，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.sw-heavy-rule（4px 粗黑国际主义分割线）、.sw-rule（1px 网格细线）、.sw-anchor（96px–136px 巨型数字/对比结论锚点，如 20s→14s / 37.67 / 8:2）、.hl-mark（高饱和明黄荧光笔涂抹底色，包裹关键短词）、.sw-grid（无外框不对称瑞士海报网格，子项用 .sw-cell）、.sw-note（底部荧光黄/主色竖线批注便签条）。',
      '- 海报骨相铁律：采用冷峻直角瑞士网格 + 手绘编辑批注反差！每页必须有且只有 1 个超大 .sw-anchor 或跨栏巨型黑体字块压住视觉重心，用 4px .sw-heavy-rule 切出强力水平基准线，并在核心结论词上使用 .hl-mark 明黄荧光笔涂抹 + 内联 SVG 手绘红圈/箭头批注；绝不用温吞的暖纸书信风或圆角卡片。',
      '- 结构范例：<div class="cd-main"><div class="sw-anchor">20s→14s</div><h2 class="cd-title">口误 <span class="hl-mark">一处没留</span></h2><hr class="sw-heavy-rule" /><div class="sw-grid"><div class="sw-cell">...</div></div><div class="sw-note">编辑部批注…</div></div>',
      '- 防溢出红线：保持鲜明留白与字号极差，底部预留 ≥ 64px 安全区，严禁正文压住页脚。',
    ].join('\n'),
  },
  {
    id: 'monocle',
    name: 'Monocle 日系深度杂志',
    pattern: /monocle|知日|日系.*杂志|暖纸留白/i,
    defaultTweaks: {
      preset: 'editorial',
      surface: '#FAF6EE',
      cardBg: '#FFFFFF',
      accent: '#8C5A2B',
      radius: 4,
      font: 'serif',
    },
    guidance: [
      '# 内置风格原语包（Monocle 日系深度杂志，优先复用以减少 CSS 体积）',
      '- 可直接使用的内置类：.mo-issue-bar（极细等宽刊号顶栏）、.mo-giant-num（右上角超大极淡衬线页码，如 01–08）、.mo-body-with-rail（左侧 44px 竖排眉批 .mo-rail + 右侧主内容区）、.mo-split（不对称 0.36fr:0.64fr 编辑部双栏）、.mo-hairline-item（无边框上下细线条目）、.mo-letter-end（暖纸上下黑细线「编者按 / 书信」尾页容器）。',
      '- 杂志骨相铁律：大面积暖纸呼吸留白（留白 ≥ 35%）、优雅宋/衬线标题与克制无衬线正文反差，穿插 .mo-body-with-rail 左侧竖排小字眉批与右上角 .mo-giant-num 淡色大页码；插图用细线画框配底边小字图注（严禁使用红黄绿 Mac 窗口顶栏）；尾页用 .mo-letter-end 书信体收尾，绝不用黑底。',
      '- 防溢出红线：单页留白充裕，底部预留 ≥ 64px 安全区，严禁文字贴边或重叠页脚。',
    ].join('\n'),
  },
  {
    id: 'manual',
    name: '工业工具说明书',
    pattern: /工业.*说明书|工具说明书|规格参数栏/i,
    defaultTweaks: {
      preset: 'tech',
      surface: '#F1F0EB',
      cardBg: '#FFFFFF',
      accent: '#EA580C',
      radius: 4,
      font: 'noto',
    },
    guidance: [
      '# 内置风格原语包（工业工具说明书，Braun / Teenage Engineering 硬件手册质感）',
      '- 可直接使用的内置类：.ind-frame（2px 硬朗深色工程外框容器）、.ind-tag（黑底白字规格铭牌如 UNIT 01 / SPEC）、.ind-tag-accent（安全橙主色铭牌）、.mn-yellow-box（醒目工业黄 #FACC15 警示标签）、.ind-giant-num（等宽巨型工序编号如 01 / P.02）、.ind-io-bar（深色三栏 INPUT / PROCESS / OUTPUT 规格公式栏）、.mn-spec-grid + .mn-spec-cell（带粗黑分割线的三栏参数铭牌表）、.ind-spec-row（带固定参数键宽的规格行）、.ind-tear-note（底部虚线撕纸注意事项条）。',
      '- 说明书骨相铁律：必须做出实体硬件操作手册/规格铭牌的秩序感！大量使用 .ind-frame 硬黑框、.mn-spec-grid 封闭规格参数格、.ind-io-bar 输入→处理→输出公式栏和 .mn-yellow-box 工业黄标签；严禁画成轻飘飘的无边框散文杂志风，严禁使用衬线体或左侧竖排眉批。',
      '- 防溢出红线：参数行精炼紧凑，正文 ≥ 22px，底部预留 ≥ 64px 安全区，严禁内容溢出页脚。',
    ].join('\n'),
  },
  {
    id: 'notebook',
    name: '红笔手账备课本',
    pattern: /手账|备课本|红笔.*批注|笔记线条质感/i,
    defaultTweaks: {
      preset: 'editorial',
      surface: '#FCF9F0',
      cardBg: '#FFFDF8',
      accent: '#C83E31',
      radius: 10,
      font: 'noto',
    },
    guidance: [
      '# 内置风格原语包（红笔手账备课本，Kokuyo 康奈尔活页备课本 × 和纸胶带 × 红笔重点批注）',
      '- 【整页活页骨架契约】每一页最外层只放一个 `<div class="nb-paper">...</div>`（已内置左侧活页装订圆孔、米黄柔和横线底纹与三层叠纸厚度阴影，会自动撑满整张卡片，严禁在 .nb-paper 外面再包多余内边距框！），内部标准三段为：`<div class="cd-header">`（放 `.nb-head-row` 双线科目页眉 + 可选 `.nb-washi` 和纸胶带分类贴）+ `<div class="cd-main">`（主体笔记）+ `<div class="cd-footer">`（页码与小记）。',
      '- 可直接组合的协调原语：.nb-head-row（双线科目/页码顶栏）、.nb-washi（半透明虚线切口和纸胶带分类条）、.nb-photo（顶部带胶带贴条的实拍相片框，内部放 `<img>` 与 `.nb-photo-cap` 图注，严禁用红黄绿 Mac 窗口框）、.nb-cornell（0.36fr:0.64fr 康奈尔左右双栏：左栏放提问/线索词、右栏放详细拆解）、.nb-summary-box（底部 5mm 方格坐标纸「📌 课后批注 / 实测小结」框）、.nb-sticky（柔和奶黄便利贴，可配 `.is-blush` 浅珊瑚粉、`.is-sage` 浅豆绿避免同色单调）、.nb-index-grid + .nb-index-card（顶部四色分类边条的 2×2 索引卡网格）、.nb-check-item（虚线底边备课勾选单）、.nb-tear-cta（尾页底部虚线撕纸行动条）、.nb-red-circle（手绘红圈重点词）、.nb-highlight（荧光黄涂抹短词）。',
      '- 【各页型满度与防空洞铁律（严禁下半页出现大片空横线！）】：',
      '  1. 封面（cover）：`.nb-head-row` + 大标题（仅圈 1 个核心痛点词 `.nb-red-circle`）+ `.nb-photo` 胶带贴图（若无原图则放 `.nb-cornell` 核心看点）+ 底部 `.nb-summary-box` 提炼 2–3 条备课导读，撑满整页；',
      '  2. 金句 / 痛点页（quote）：绝不能只写两行大字留出半页空白！必须采用「三层康奈尔读书笔记」——上半大号摘抄原句（配 `.nb-highlight` 荧光划重点），中部接 `.nb-cornell` 左右双栏拆解「为什么卡住 vs 实际上怎么破」，底部压一块 `.nb-summary-box` 方格纸课后顿悟；',
      '  3. 数据 / 对比页（metrics / compare）：上方用醒目对比数字或 `.nb-cornell` 前后对照，中部展开 3–4 条完整实测细节（每条写满 1–2 行），底部配 `.nb-summary-box` 或 `.nb-sticky`（可混用 `.is-sage` / `.is-blush`）收口；',
      '  4. 矩阵与清单页（grid / list）：矩阵页优先用 `.nb-index-grid > .nb-index-card` 四色索引卡，清单页用 `.nb-check-item` 勾选行 + 底部方格小结；严禁连续两页都画 2×2 黄色方块；',
      '  5. 尾页（end）：上方总结标题 + 中部 3–4 条完整 `.nb-check-item` 今晚行动清单 + 底部 `.nb-tear-cta` 虚线撕纸互动条收尾。',
      '- 【视觉协调红线】：红笔色与 `.nb-stamp` 印章要克制点睛——全套最多只在封面或尾页盖 1–2 次 `.nb-stamp`，严禁每页右上角都贴同一个倾斜红印章！正文以温润深炭墨色为主，每页红笔圈注/荧光高亮不超过 2 处，确保整本手账清爽耐看。',
    ].join('\n'),
  },
  {
    id: 'tech',
    name: '工程实测报告',
    pattern: /工程实测报告|终端日志.*实测|指标仪表盘.*代码终端窗/i,
    defaultTweaks: {
      preset: 'tech',
      surface: '#F3F6FB',
      cardBg: '#FFFFFF',
      accent: '#2563EB',
      radius: 14,
      font: 'noto',
    },
    guidance: [
      '# 内置风格原语包（工程实测报告，硬核 Lab Benchmark + CLI 终端 + Bento 仪表盘）',
      '- 可直接使用的内置类：.tc-term（深色 #0F172A 代码/日志终端窗，含 .tc-term-bar 顶栏与等宽命令输出行）、.tc-kpi-grid（紧凑 Bento 指标网格）、.tc-kpi-card（带细边框与顶栏微标的实测数据卡）、.tc-meter + .tc-meter-fill（横向耗时/积分实测对比条）、.tc-diff-table（结构化 BEFORE vs AFTER 对照表）、.tc-chip（等宽状态胶囊）。',
      '- 工程报告骨相铁律：体现真实的软件工程评测/Benchmark 质感！封面与流程页优先使用 .tc-term 深色命令行终端窗展示真实输入输出与耗时日志；数据页用 .tc-kpi-grid 指标卡 + .tc-meter 横向对比进度条呈现硬核指标；对比页用 .tc-diff-table 双栏对照；严禁退化成纯文字无边框散文列表或杂志衬线风。',
      '- 防溢出红线：终端日志控制在 3–5 行精炼关键句，底部预留 ≥ 64px 安全区，严禁溢出画布。',
    ].join('\n'),
  },
  {
    id: 'editorial',
    name: '编辑部杂志画报',
    pattern: /杂志画报风|编辑部杂志画报/i,
    defaultTweaks: {
      preset: 'editorial',
      surface: '#FAF7F2',
      cardBg: '#FFFFFF',
      accent: '#C85A32',
      radius: 12,
      font: 'serif',
    },
    guidance: [
      '# 内置风格原语包（编辑部杂志画报，Kinfolk / 人物画册级视觉叙事）',
      '- 可直接使用的内置类：.ed-kicker（带短横线点缀的画报眉标）、.ed-serif-hero（大号高反差衬线主标题）、.ed-asym（0.34fr:0.66fr 非对称画册双栏，左栏放导语/小字注解、右栏放正文或画幅）、.ed-dropquote（上下双线围合的画册级大号金句跨页块）、.ed-fig + .ed-fig-cap（干净无顶栏的画册图版与底部斜体/小字展签图注）。',
      '- 画报骨相铁律：追求独立人文画册的静谧感与构图张力——大面积暖砂纸留白、大号衬线标题（.ed-serif-hero）、非对称双栏（.ed-asym）与整页呼吸感金句（.ed-dropquote）；配图一律用 .ed-fig 画册图版（严禁套红黄绿 Mac 窗口顶栏或假按钮）；若使用大号装饰水印数字，必须加 opacity: 0.10–0.14 且避开标题核心字区。',
      '- 防溢出红线：克制每页字数，宁少勿挤，底部预留 ≥ 64px 安全区。',
    ].join('\n'),
  },
  {
    id: 'vinyl',
    name: '黑胶唱片 × 潮流 Zine',
    pattern: /黑胶|唱片|vinyl|潮流.*zine|拼贴/i,
    defaultTweaks: {
      preset: 'bold',
      surface: '#F6F2EC',
      cardBg: '#FFFFFF',
      accent: '#E11D48',
      radius: 6,
      font: 'noto',
      decor: 'none',
    },
    guidance: [
      '# 内置风格原语包（黑胶唱片 × 潮流 Zine，100% 全出血深黑唱片封套 + 尾页全出血黑白拼接）',
      '- 全出血根容器铁律（消灭外圈浅色白边与双层缩进）：第 1 页至倒数第 2 页最外层固定包裹 <div class="vn-sleeve">...</div>（已内置全出血深黑底 var(--xhs-dark)、白字与 58px 64px 50px 标准安全边距，严禁再在 pageCss 里给外层或子容器重复写 background: var(--xhs-dark) 或额外套 60px 外层 padding）；最后一页尾页最外层固定包裹 <div class="vn-finale">...</div>，内部用上半 <div class="vn-dark-top">...</div> + 下半 <div class="vn-finale-light">...</div> 实现 100% 贴边上下黑白拼接（半露黑胶 SVG 压在黑白交界线上，上方引言右侧预留间距避开黑胶圆盘不压字）。',
      '- 可直接使用的内置类：.vn-sleeve（全出血深黑唱片封套根容器）、.vn-finale + .vn-dark-top + .vn-finale-light（尾页全出血上下黑白拼接三件套）、.vn-wm（右上角 200px 巨型低透明 0.085 背景页码水印，请直接用 .vn-wm 勿自造无透明度的纯白大字）、.vn-sticker（微倾 -2.4° 高饱和撞色贴纸，如 SIDE A · TRACK 01 / INSERT · TAKE 1 / LOUDNESS DATA）、.vn-ribbon（微倾 -1.8° 全宽撞色斜切色带）、.vn-tape（微倾半透明虚线胶带）、.vn-sleeve-shot（宽幅唱片内页实测图框，横向撑满内容区展示架构图/软件截图，白底深字图注）、.vn-polaroid（通栏宽白边相框）、.vn-eq（5 柱音频均衡器，内放 5 个 <i>）、.vn-bar-row / .vn-bar-track / .vn-bar-fill（红/黑/浅粉三色「LOUDNESS DATA 响度能量条」）、.vn-spec-strip（底部深黑三栏 TRACK A / B / C 规格栏）、.vn-track（黑胶曲目单细线清单行）。',
      '- 封面铁律：在 .vn-sleeve 内，左侧放超大跨行粗体标题（≥ 84px）配微倾 .vn-sticker，右上角放半露在画布真边缘的大号内联 SVG 黑胶唱片（同心沟槽 + var(--xhs-accent) 中心圆标）与标题形成对角张力，绝不留大片空黑；底部配音频声波折线 SVG。',
      '- 配图宽幅主视觉铁律（消灭邮票小图）：凡携带 imageUrl 的内页，一律在 .vn-sleeve 内采用「上下堆叠宽幅构图」——使用 .vn-sleeve-shot 让实测截图/流程图横向撑满内容区（宽度占内容区 85%–100% / ≥ 880px，height: auto，max-height: 520px，object-fit: contain），把曲目行或精炼步骤排在图框下方；严禁排成「左文字 + 右侧 300px 窄栏挂小拍立得」的左右双栏邮票图！',
      '- 数据/实测页铁律（LOUDNESS DATA）：用 .vn-sticker("LOUDNESS DATA") + .vn-eq 开篇，主体用 3 组 .vn-bar-row（交替使用红色 .vn-bar-fill、纯黑 .is-dark、浅粉 .is-soft 响度能量条，条内直接标核心数字）+ .vn-ribbon 斜切结论红带 + .vn-spec-strip 底部深黑三栏（TRACK A / B / C），绝不画普通四宫格白卡片。',
      '- 页码水印与防撞红线：右上角巨型水印（.vn-wm）必须严格填写当前真实页码 pageNumber（如第 4 页必写 04，严禁误写成章节号 TRACK 03 的 03）；底部斜切色带（.vn-ribbon）必须独占一行放在页脚上方，严禁塞进页脚栏与 SIDE A / 02 页码同行挤压重叠。',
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
    tagline: '黑胶装置 · 响度能量条 · 宽幅画幅',
    designPrompt: '独立黑胶唱片封套 × 东京潮流 Zine 拼贴风格：全出血无白边深黑唱片封套打底（第 1 页至倒数第 2 页 100% 铺满深黑画布，绝不留浅色外框；仅最后一页尾页采用全出血上下黑白拼接），封面左侧超大跨行粗体标题（≥84px）与右上角贴边半露大黑胶唱片 SVG 形成对角张力、配微倾贴纸（SIDE A · TRACK 01）与声波线；数据实测页用 LOUDNESS DATA 贴纸 + 5 柱均衡器 + 红/黑/浅粉三色横向响度能量条 + 斜切结论红带 + 底部深黑三栏 TRACK 规格条；其余内页配 200px 低透明淡页码水印与斜切撞色带，凡带配图的内页一律用宽幅唱片内页图框上下堆叠通栏展示（严禁缩成窄侧栏小拍立得）；尾页上下全出血黑白拼接（半露黑胶压交界线）配细线 Tracklist 曲目单，绝不用普通圆角白卡片。',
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
  const explicitPrompt = String(designPrompt || '').trim()
  if (explicitPrompt) {
    const direct = XHS_STYLE_KITS.find(kit => kit.pattern.test(explicitPrompt))
    if (direct) return direct
  }
  const fallbackHaystack = [
    explicitPrompt,
    String(artDirection?.genre || ''),
    String(artDirection?.visualLanguage || ''),
  ].filter(Boolean).join(' ')
  if (!fallbackHaystack) return null
  return XHS_STYLE_KITS.find(kit => kit.pattern.test(fallbackHaystack)) ?? null
}

export function resolveStyleDefaultTweaks(designPrompt = '', artDirection = null) {
  const kit = resolveXhsStyleKit(designPrompt, artDirection)
  return kit?.defaultTweaks ? { ...kit.defaultTweaks } : null
}

function truncateStyleLabel(text, maxChars = 14) {
  const chars = [...String(text || '').replace(/\s+/g, ' ').trim()]
  if (!chars.length) return ''
  return chars.length > maxChars ? `${chars.slice(0, maxChars).join('')}…` : chars.join('')
}

export function resolveXhsRunStyleMeta({ designPrompt = '', artDirection = null } = {}) {
  const cleanPrompt = String(designPrompt || '').trim()
  if (cleanPrompt) {
    const exactOption = XHS_DESIGN_STYLE_OPTIONS.find(item => item.id !== 'auto' && item.designPrompt === cleanPrompt)
    if (exactOption) {
      return { styleId: exactOption.id, styleLabel: exactOption.label }
    }
    const directKit = XHS_STYLE_KITS.find(kit => kit.pattern.test(cleanPrompt))
    if (directKit) {
      const opt = XHS_DESIGN_STYLE_OPTIONS.find(item => item.id === directKit.id)
      return { styleId: directKit.id, styleLabel: opt?.label || directKit.name }
    }
    return { styleId: 'custom', styleLabel: `自定义 · ${truncateStyleLabel(cleanPrompt, 12)}` }
  }
  const genre = truncateStyleLabel(artDirection?.genre || '', 12)
  if (genre) {
    return { styleId: 'auto', styleLabel: `AI 定制 · ${genre}` }
  }
  return { styleId: 'auto', styleLabel: '自由发挥' }
}
