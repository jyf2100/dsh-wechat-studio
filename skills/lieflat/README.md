# lieflat · 本地 AI 味检测（vendored）

本目录是 [lieflat-less-ai-tone](https://lieflat.work/skills/less-ai-tone/) skill 的**内置副本**，只取其中的检测脚本 `scripts/detect.py`，供成稿台「AI 味检测 · 本地」提供方离线调用（纯 stdlib Python，无需任何 API Key）。

## 出处与版本

- 上游：`lieflat-less-ai-tone` skill（作者 shiujan），2026-11-11 上游 last push 版本
- 拷贝日期：2026-12-08
- 语料依据：629 篇对照（第一轮）+ 270 对同题同事实配对复测（第二轮），见上游 RESEARCH.md

## 本地补丁（与上游的唯一差异）

JSON 输出新增 `grades` 字段（规则名 → 等级 `A/B/H/X/F`），供宿主映射层按等级过滤：

- `A/B` 级命中 → 段落标红（AI 味）
- `H` 级（拟人化喻体，上游定义为人审区）→ 段落 suspect，不进一键处理
- `X` 级（已否决）与 `F` 级（破折号/分号/引号，按字符密度计、无行号）不产生段落标记
- `syn_hits`（同义词轮换组）按 `B` 级计

除该字段外与上游逐字一致。跟上游更新时：用新版 `detect.py` 覆盖 `scripts/detect.py` 后，把上面这段 `grades` 补丁重新打上即可；也可以在用户数据目录放 `skills/lieflat/scripts/detect.py` 覆盖内置版（设置页自检会显示实际生效的路径）。

## 授权

上游为 **CC BY-NC 4.0**（见 [LICENSE.md](./LICENSE.md)）——本检测组件仅供**个人/非商业用途**，随本开源项目再分发已保留署名与许可全文。商用授权请至 [lieflat.work](https://lieflat.work/skills/less-ai-tone/#pricing) 购买。
