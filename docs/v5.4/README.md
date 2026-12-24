# v5.4.0 · 真机二轮：高亮/堆叠/导航/取消筛选 + 更新下载进度

2026-12-24 13:17–13:30 用户真机反馈（手机已装 v5.3.0）。交付版本：**v5.4.0 / versionCode 29**。

> Release：[v5.4.0](https://github.com/zenith88huang/gym-planner/releases/tag/v5.4.0) · [发版记录](01-发版记录.md)  
> 更新弹窗的 Codex 精修：[02-Codex-brief-更新进度弹窗.md](02-Codex-brief-更新进度弹窗.md)（本版为主线程第一版；Codex 设计产出后接下一版）。
>
> **v5.4.1 已接 Codex 精修弹窗**：见 [03-Codex-弹窗设计落地.md](03-Codex-弹窗设计落地.md)、[04-v5.4.1 发布记录](04-v5.4.1发布记录.md)、`codex-progress-design/`；Release [v5.4.1](https://github.com/zenith88huang/gym-planner/releases/tag/v5.4.1)。

![v5.4.0 总览](evidence/overview.jpg)

## 用户反馈 → 根因 → 修复

### 1. 手机 5.3 的周图高亮没有了（“和演示的画面不一样”）
- 用户手机周视图（`evidence/user-week-no-highlight.png`）：透明浮雕正常、无深色方框，但胸部/肩/腹/三头等**完全灰阶**；像素检测无 accent 色。
- 根因：高亮依赖 CSS `mask-image` + `mix-blend-mode`；用户设备的 Android WebView 没渲染这组效果。v5.2 用户说“肌肉没有做高亮”、v5.3 周图仍灰，说明不是新 mask 形状问题，而是 WebView 对 CSS mask 兼容问题。桌面 Edge 一直能显示，所以本地演示看不出来。
- 修复：`atlas.js` 新增 **Canvas 合成高亮**（`paintHighlightSurfaces` / `repaintHighlightSurfaces`）：
  - 用 mask 的 alpha 以 `destination-in` 抠出主题色层，再按 `color .773 + normal .2` 叠到底图；不依赖 CSS mask / blend。
  - Canvas 成功后 stage 加 `.stage-canvas-ready` 隐藏 CSS 回退层；Canvas 失败则保留 CSS mask 回退。
  - `MutationObserver` 自动覆盖路由、日历重绘、`<details>` 展开；`applyAppTheme()` 换主题时重画；`resize` 节流重画。
  - 只用 Canvas 绘制、不读像素，`file://` 下图片 taint 也能画；实测 `file://` 页面 2 个周图 Canvas 正常。
- 验证：`evidence/week-highlight-canvas.png` 与 `week-highlight-masks-disabled.png` 两张截图**文件哈希完全相同**（在页面里全局禁用 `mask-image` 后画面不变）→ 高亮完全由 Canvas 提供。局部肌群页、动作归属格、映射预览同样走 Canvas。

### 2. 动作库堆叠卡在浅色下发黑
- 用户截图（`evidence/user-library-stack-black.png`）底部卡片被压成黑色；根因是 `interactions.js` 的 `attachEdgeStack` 对所有主题统一 `filter: brightness(1 - .45*p)`。
- 修复：仅深色主题保留 `brightness`；浅色改为 `opacity: 1 → .9` 的轻微层叠 + 原来的缩放/位移。实测底部挤压卡：浅色 `filter=""`、`opacity=.9`；深色 `brightness(.55)`、`opacity=""`。见 `evidence/library-stack-light-bottom.png` / `library-stack-dark-bottom.png`。

### 3. 记录页底部导航栏与其它页位置不同
- 根因：媒体查询错位——`.journal-screen` 的 `padding-inline:10px` 只在 `max-width:345px`，而底栏的 `margin-inline:-10px` 在 `max-width:360px`。346–360px 宽度时正文仍缩进 14px、底栏只回补 10px → 底栏整体缩进 4px；用户手机 CSS 宽度约 360px（1260px 屏 ÷ 3.5），正好踩中。
- 修复：底栏 `-10px` 补偿也改为 `max-width:345px`，与正文内边距断点一致。实测 360px：记录页与设置页 tabbar 都是 `x=0/w=360`，五个中心点都是 `36/108/180/252/324`。截图 `evidence/records-360-after.png`、`settings-360.png`。

### 4. 删除选中日期后的「回到X月/本周」按钮
- 已移除 `#rCal` 及“回到X月/回到该周/回到本周/回到X年”逻辑；选中日期行只留日期。再点日历里已选中的同一天即取消筛选并回到近期记录——原有 toggle 逻辑保留并补测试；选中日期汇总仍显示当天日期。

### 5. 新增：应用内更新下载进度弹窗
- `screens.js` 新增 `openUpdateProgress` / `upgRender` / `handleAtlasUpdateProgress`（`window.__atlasUpdateProgress`）；`openUpdateSheet` 点「立即更新」后不再只弹 Toast，而是弹 **「正在更新」**。
- 状态：`preparing`（准备/不确定进度条）→ `permission`（需允许安装未知应用；「继续更新」重试）→ `downloading`（大号百分比 + 进度条 + 已下载/总大小 + 速度 + 剩余时间）→ `verifying`（校验）→ `installer`（100% + 「重新打开安装器」）→ `error`（原因 + 重试）/ `cancelled`（重新下载）/ `cancelling`。
- 原生 `MainActivity.Bridge`：`downloadAndInstall` 现在按 ~160ms 回传 `{phase,bytes,total,speed,message,fileName,versionName}`；新增 `cancelUpdateDownload` 与 `installDownloadedApk`；下载用 `update-<session>.tmp` + `updateSession` 防取消/重试竞态。权限缺失时不再只弹 Toast，而是回 `permission` 并打开系统授权页。
- 返回键：下载中吞掉返回（防误退）；权限/失败/取消/安装器态返回=关闭弹窗（`main.js __androidBack`）。
- 320px 也验证不溢出（`evidence/update-downloading-320.png` / `update-permission-320.png`）；浅/深主题截图见 evidence。
- **重要说明**：该进度窗需要“新版本 JS + 新版本原生”同时具备。当前手机 5.3 → 5.4 这次升级仍走 5.3 的旧更新弹层（旧包没有新代码），下载时只有旧 Toast；**装到 5.4 之后的下一次更新起**才会出现「正在更新」进度弹窗。

## 验收

| 项 | 结果 |
|---|---|
| `node test.js` | **256 通过 / 0 失败** |
| `node test-ui.js` | **294 通过 / 0 失败**（+14：更新弹窗进度/校验/安装器/重开/返回/权限/取消/失败；rCal 移除与再点取消） |
| 浏览器 QA（Edge 无头） | v5.4 代码全路由：390×844 / 320×700 × 浅/深 × 16 路由 = 64 条，**0 溢出 / 0 pageerror**；另补 360px 导航对比、进度弹窗 390/320/浅深、堆叠浅/深、CSS mask 禁用、file://、映射 details 展开 |
| APK | `dist/FormAtlas-v5.4.0.apk` **61,552,239 字节**；versionCode 29；v2+v3 签名（同证书）；dex 含 `cancelUpdateDownload`/`installDownloadedApk`/`updateSession`；web 资源已包含进度弹窗、Canvas 高亮与 rCal 移除 |

## 未验证 / 局限

- **未在真机运行**：本机无 Android 设备。原生下载进度、权限跳转、取消下载、系统安装器返回、5.4 之后再次升级的弹窗效果，需要用户下一次更新时真机确认；我们只做了 Java 编译、dex 字符串核对、JS 状态机测试与桌面模拟。
- Canvas 高亮是“绘制层”，不读取像素，也不与 CSS mask 同时显示（`stage-canvas-ready` 隐藏回退）；如果某个界面没出现高亮，先看该 stage 是否拿到 Canvas（真机可用调试或反馈截图）。
- 动作库堆叠浅色从“压黑”改为“轻微透明+缩放”，是设计选择；若希望浅色完全不动，可再调 `opacity` 系数。
- 可选动效与 v5.3 其余已知局限（11 月旧图、Stitch 未用、mask 美术标注）不变。
