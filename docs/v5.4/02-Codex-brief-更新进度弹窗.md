# Codex 设计外包 brief · 应用内更新「正在更新」进度弹窗（v5.4 → 下一版）

> 2026-12-24 ｜ 用户原话：“对了，这个弹窗也交给 codex chatgpt 6.3astra 中来设计一下，依旧是设计总章与高标准。”  
> 这是**独立 brief**：先读本文件，再读列出的设计总章与当前实现；不需要读整个 App 的历史。输出只写审计交付目录，不改 App 源码。

## 1. 背景与用户要什么

- 产品：修身策 Form Atlas，自用 Android 健身记录 App（纯前端 + WebView 壳，无框架/外部依赖）。
- 用户手机刚装 v5.4.0。v5.4.0 新增了应用内更新的**下载进度可视化弹窗**，目前是我们主线程的**第一版实现**（能用、信息齐全，但设计还没外包精修）。
- 用户现在明确要求：**把「正在更新」下载进度弹窗也交给 Codex（GPT-6.3 Astra，中度思考），按设计总章与高标准设计。**
- 上一轮 Codex B 的周目标页/品牌/底栏设计用户已看到并反馈“手机 5.4 仍与演示有差异”，其中高亮/堆叠/底栏缩进/回到月问题我们已在 v5.4 修复；这次聚焦弹窗设计，不重复做那些。
- 用户偏好（v5.1 设计总章）：**首页是目前最成功、视觉最舒服的标准**。年鉴纸面、书卷气但克制、宋体题字、衬线数字、细线/留白、主题 accent、不要通用暗色科技风；按钮/手势要稳、主次一眼分明；文案短、纯事实。请先读总章再设计，不要套一个通用“下载进度条”模板。

## 2. 先读（按顺序）

1. `docs/v5.1/09-设计规则基线.md`
2. `docs/v5.1/10-讨论锚点记录.md`
3. `docs/v5.3/03-Codex-B设计落地记录.md`（上一轮 B 的最终取舍、哪些已进 App）
4. `docs/v5.4/README.md`（本轮反馈/修复/弹窗现有状态）
5. 当前实现（**请不要改**）：
   - `screens.js`：`openUpdateProgress / upgRender / upgStartDownload / upgCancel / upgReinstall / handleAtlasUpdateProgress`（约在 `// v5.4：应用内更新的下载进度弹窗` 段）；`openUpdateSheet` 里 `#upNow` 的入口。
   - `styles.css` 末尾 `/* v5.4：应用内更新 · 正在更新弹窗 */` 与之前 `.sheet / .sheet-mask`。
   - `main.js` `window.__androidBack` 对进度弹窗的返回键处理。
   - `docs/v5.4/evidence/`：`user-settings-v5.3.png`（用户手机设置页）、`update-preparing.png`、`update-downloading-light.png`、`update-downloading-dark.png`、`update-permission.png`、`update-installer.png`、`update-error.png`、`update-downloading-320.png`、`update-permission-320.png`、`overview.jpg`。
   - 用户手机实际观感截图：`user-week-no-highlight.png`、`user-library-stack-black.png`（说明真实设备 CSS 尺寸约 360px 宽、字体观感偏大；需要按 390 与 320 都检查，真机是 ~360 宽）。

## 3. 要设计的弹窗（现有状态机，必须覆盖）

入口：设置 / 首页更新提示 → 更新说明底部弹层 → 点「立即更新」→ 当前会关闭说明弹层，弹出这个 `正在更新` 弹窗（覆盖在 App 上，带遮罩）。下载由原生线程完成，JS 只呈现状态。

状态与必需信息（`phase`）：

| phase | 必需内容 | 当前动作 |
|---|---|---|
| `preparing` | “正在更新”/准备下载；不确定进度也应有动感；显示 v 版本、总大小（已知时） | 取消下载 |
| `permission` | 需要允许「修身策」安装未知应用；说明允许后回来点继续；不能像报错 | 关闭 / 继续更新 |
| `downloading` | **百分比**、进度条、已下载/总大小、速度、剩余时间（可选）、v5.4.0；下载完成将自动打开系统安装器 | 取消下载 |
| `verifying` | 正在校验安装包 / 马上打开系统安装器；100% | 无（短暂） |
| `installer` | 下载完成；请在系统安装器里点「安装」；若已关闭可重新打开；100% | 关闭 / 重新打开安装器 |
| `cancelling` | 正在取消…（短暂） | 无 |
| `cancelled` | 已取消更新；本次没有安装任何内容；当前版本不受影响 | 关闭 / 重新下载 |
| `error` | 更新失败 + 具体原因（如 HTTP 403、安装包不完整、无法启动安装器）；当前版本不受影响 | 关闭 / 重试 |

- 真实原生 payload 字段：`phase, bytes, total, speed, message, fileName, versionName`。`bytes/total` 可能很大（约 61.5MB），`total` 偶尔可能是 0（需回退 `info.apkSize` 或 indeterminate）；`speed` 可能为 0 或缺失；百分比需 0–100。
- 返回键：下载中必须吞掉返回，不误退出/关闭；可关闭态（权限/失败/取消/安装器）返回 = 关闭。遮罩在下载/准备/校验中不可点关闭。
- 弹窗在深 / 浅模式、六套 accent（石墨/孔雀绿/靛蓝/赤陶/橄榄绿/蓝灰）下都要成立；不得依赖仅桌面可用的 CSS（如 CSS mask）；`color-mix` 若使用请给 fallback。
- 可移植 hooks（尽量保留，方便直接接现有 JS）：
  - 根：`.update-progress-sheet[data-phase]`；子元素当前 id：`upgBadge/upgTitle/upgSub/upgMeter/upgPct/upgPctUnit/upgRail/upgFill/upgBytes/upgSpeed/upgNote/upgActions`；动作 id：`upgClose / upgContinue / upgCancel / upgReinstall / upgRetry`。
  - 可改 markup/CSS/JS 文本生成，但必须交付**完整可替换的片段或 patch**，并说明替换位置；不要破坏 `openUpdateProgress / handleAtlasUpdateProgress` 的状态逻辑与表单行为。
  - 弹窗目前是底部 sheet（`.sheet glass`，宽 390 时左右 12px，320 时左右 12px）。可以提出更适合“高信任、专注下载”的模态形态（底部 sheet / 居中卡 / 其它），但要考虑手机单手、WebView 键盘不弹、遮罩、返回键与系统安装器切换。

## 4. 设计要求（高标准）

1. **第一眼**：明确“正在更新”，版本号、进度百分比与下一步（会自动打开安装器/需要权限/请完成安装）一眼可读。不是普通系统下载器/科技仪表盘。
2. **修身策自己的语言**：从设计总章出发，让弹窗和首页/周目标页/已保存页是同一个「修身策」；可用年鉴/纸墨/刻度/细线/编辑节奏/衬线数字/安静的仪式感。避免仅把现有圆角卡换颜色或加大字号。
3. **进度可视化**：不只百分比数字；要有一个有性格、可读的进度表达（进度轨/刻度/形变/墨迹等均可，但不要为炫技牺牲可读性）。速度、已下载/总大小、剩余时间要清楚但不挤；小屏 320 也不能溢出/换行错乱。
4. **状态完整**：权限、失败、取消、校验、安装器不是补丁式附注；每个状态有自己的主次与一句话指引；不要出现“错误即红屏/科技报警”。
5. **动效**：克制、连续、有节奏（状态切换、进度推进、不确定态的呼吸/滑动）；必须可 `prefers-reduced-motion: reduce` 关闭；不得阻塞原生下载回调和安装器。
6. **可达性/触控**：所有可点控件 ≥44×44 CSS px；正确 `role=dialog/aria-modal/aria-labelledby`、进度 `role=progressbar` + aria-valuenow，状态文本可被读屏；颜色对比足够；小屏 320 和 360（用户真机）、390 都过；安全区/底部环境。
7. **实现约束**：离线、无外部字体/库/网络资源；只用 App 既有 CSS 变量与本地资源（可加内联 SVG）；不依赖会在 Android WebView 失效的 CSS（例如 CSS mask 组合；Canvas 可以但没必要）；不给 App 增依赖；不修改 `data.js` 版本、`AndroidBridge` 方法签名。
8. **文案**：简体中文短句，务实、不夸大；保留现有事实信息（v 版本、大小、百分比、速度、已下载、安装提示、失败原因）；不得暗示后台自动安装或跳过系统确认。

## 5. 交付（写到审计目录，不改 App 源码）

交付根：`C:\Users\CJY\WorkBuddy\2026-10-20-23-48-23\gym-v51-audit\capability-tests\v54-progress-design\`

必须：
- `REPORT.md`：概念/取舍、与总章的关系、至少 2 个方向（可都做或推荐一个 + 落选理由）、状态图、320/390/360 与浅深/多 accent 的检查结果、局限。
- 可直接离线打开的 `index.html` 原型：能切换全部 phase、六套主题浅深、390/320、用滑杆/按钮模拟下载进度/速度/剩余时间（或自动播放），并能看到对应动作按钮（点击只做演示/回调日志，不接真实网络）。
- `progress.css`（或完整替换样式）与 `progress.html` 片段/完整 `screens.js` 补丁、说明如何接入当前 `openUpdateProgress/upgRender`（保留 hooks 或给出替换映射）。
- `previews/`：至少 390 与 320，浅/深，孔雀绿；推荐覆盖全部 6 accent 以及 preparing / permission / downloading 35%+65% / verifying / installer / cancelled / error；并提供一张总览联系表。
- 自检：`checks.json` 或 REPORT 表，列出每场景最小控件、横向溢出、对比度/文本截断等结果。像上一轮 B 报告一样给出真实渲染/交互验证，不写“目测很好”。
- 如果时间有限，优先：**下载中（浅/深、390/320）> 权限/安装器/失败 > 其它状态 > 六套全量截图**。不要只交静态一张图。

## 6. 备注

- 用户手机的字体观感比桌面 390 预览偏大、CSS 宽约 360；请把 360 当作真实主视口一并检查，但不要强制改系统字体。
- 当前 v5.4.0 已发布；Codex 的设计会在下一版（v5.4.1+）接入，不要操心发布/文档/源码提交。
- 请先回复：你的设计判断 + 2–3 个方向取舍 + 计划验证矩阵，再开始做；完成后给最终推荐与接入说明。
