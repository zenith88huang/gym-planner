# Codex GPT-6.3 Astra · 「正在更新」弹窗设计落地（v5.4.1）

> 用户 2026-12-24 追加：“对了，这个弹窗也交给 codex chatgpt 6.3astra 中来设计一下，依旧是设计总章与高标准。”  
> 已在 Codex 新开对话（项目「健身app」、GPT-6.3 Astra、中度思考），只给隔离 brief `02-Codex-brief-更新进度弹窗.md`；Codex 先回方向/验证矩阵，再自选自检并交付。  
> 设计交付原件：`docs/v5.4/codex-progress-design/`（REPORT、67 张预览、原型、`screens.progress.js`、`progress.css`、checks）；生成过程在审计目录 `...\v54-progress-design\`。

## 1. Codex 的设计判断

- 现版问题：**“正在更新”和版本号各写了两遍**；320px 下速度与剩余时间被挤到另一行；弹窗更像通用下载器。  
- 比较 3 个方向：环形进度（320 放不下传输信息、与现有说明弹层跨度大）／**横向刻度尺 + 底部纸面（采用）**／大数字 + 单根细线（省高度但估读区间弱，像分隔线）。
- 采用：**横向刻度尺**。左侧大百分比对应下方三角指针；右侧先读已下载/总大小，再读速度；标题上右侧 `.upg-eta` 单独放估时，320 不挤行。只用 v5.3 B 已落地的短杠铃、宋体题字、直立衬线数字、周目标页刻度语言；不加人体插图（A33/A34 图另有用途）。
- 结构：眉栏 = 短杠铃 + 修身策 + 细线 + 版本号（版本只出现一次）；标题；副行（状态 + 估时）；读数区（大 % + 已下载/总大小 + 速度）；**41 根刻度 + 0/25/50/75/100**；说明；按钮；读屏播报 `.upg-live`。
- 状态：preparing 显示已知大小与 `…`、取消；permission 说明授权与继续；downloading 大 %/总量/速度/ETA；verifying 与 installer 的 100% 只表示“包已下载”，校验和系统确认各有标题；cancel / retry / reinstall 对应动作；error 只把具体原因着 danger 色；取消中隐藏读数。
- 交互/可达性：焦点进入弹窗；打开时 `#app.inert=true`、关闭恢复并还焦点给原元素；Tab 循环；Escape 仅可关闭态；遮罩点击仅可关闭态；下载/准备/校验/取消中吞掉返回。按钮≥48px；最低对比 5.07:1；减少动效时关掉过渡/动画，用静态细线与文字。
- 细节：总量优先原生正值再回退 `info.apkSize`；未知总量时显示 `…` + 不定进度并移除 `aria-valuenow`；百分比向下取整；显式零速撤下估时、缺速用相邻采样；取消中及取消后忽略迟到 `preparing/downloading`；阶段不变不重建按钮（保按压）；`data-phase` 驱动过渡。

## 2. 接入 App（本次实际改动）

1. `screens.js`：用 Codex `screens.progress.js` **全文替换**原 `let updateProgress = null;` → `window.__atlasUpdateProgress = handleAtlasUpdateProgress;` 闭区间；保留 `openUpdateSheet/#upNow`，保留 `closeSheetEl`、`SEAL_MARK/el/esc/hideToast/haptic`。  
2. `styles.css`：用 `progress.css` 替换旧 v5.4 进度样式块（放在末尾，保留通用 `.sheet` 与主题 token）。  
3. **小增补**：`upgReadableError()` 把原生异常翻成一句可执行中文（`HTTP 403 · 服务器拒绝了下载请求。` / HTTP 404 / 网络失败 / 安装包不完整 / 大小不一致；未知原因原样显示），不改原生协议。  
4. 未改 `AndroidBridge`、`MainActivity`、`openUpdateSheet`、`main.js __androidBack` 的 hooks；`#upg...` 12 个内容 id、5 个按钮 id 保留。  
5. 版本：**v5.4.1 / versionCode 30**。

## 3. 验证

- Codex 自检：Edge 159 file://，320×680 / 360×780 / 390×844 × 六主题 × 浅深 × 8 阶段 × 下载 35%/65%= **324 组**；另在原 App 首页内存叠加 JS/CSS 从 `#upNow` 走三宽度 ×8 态 =24 组。**横向溢出 0 / 文本裁切 0 / 需要纵滚 0**（348 例）；按钮最小边 48px；最低文字对比 5.07:1；含返回/遮罩/继续/取消迟到/重下/重开/Tab/按钮稳定等；`checks.json` 记录每例。
- 本机集成后：`test.js` **256**、`test-ui.js` **294** 全过（29 组进度弹窗测试沿用新 DOM/ID；新增可读错误断言）。  
- 本机实际 App（Edge 无头）截图：`evidence/v541-progress-downloading.png`（390 浅）、`v541-progress-dark.png`、`v541-progress-320.png`、`v541-progress-360.png`、permission/installer/error；
  - 390：百分数 65、`38.7 MB / 58.7 MB`、`2.4 MB/s`、`剩余约 9 秒`；320 弹窗 296×389、底部 668/680；360 弹窗 336×396.5、底部 768/780；无横向溢出；0 pageerror。
  - 错误：`HTTP 403 · 服务器拒绝了下载请求。` 由 `upgReadableError` 映射。
- 视觉原件：`codex-progress-design/previews/overview.jpg`（八阶段总览）、`themes.jpg`（六主题）、`app-360.png`（原页面叠加）、67 张逐场景 PNG。

## 4. 局限 / 未验证

- Codex 的 348 例是桌面 Edge；本机集成复测也是 Edge 无头。**未在 Android WebView / TalkBack / 真实 5.4.0→5.4.1 下载链路**上验证。字体回退、安全区、系统返回、权限往返、下载中断、安装器返回需真机确认。
- 实际进度弹窗需新版本 JS + 新版本原生同时具备；5.3→5.4.1 仍走 5.3 旧弹层、5.4.0→5.4.1（若先装 5.4.0）会走 5.4.0 的第一版弹窗；**5.4.1 之后的下一次更新**才是这套 Codex 精修弹窗。
- `st.app.inert` 极老 WebView 若不支持会被忽略（不影响焦点循环与按钮/返回语义）；未做跨 WebView 真机矩阵。
