# 修身策 · Form Atlas

自用的 Android 健身记录 App：**重量为自变量、次数浮动，记录是核心**。不做计划板、不给加重建议，只把每次训练记清楚。

- 纯前端（原生 JS + CSS，无框架、无后端、无外部依赖），数据存本机 `localStorage` / 原生桥接
- Android 壳为单 Activity WebView，使用 PowerShell 或 Bash 直接构建 APK。
- 当前版本 **v5.5.0**（versionCode 31）。[下载 APK](https://github.com/zenith88huang/gym-planner/releases/latest)
- 旧版 GymPlanner 可通过应用内更新覆盖安装，沿用原应用 ID 和签名。

## 界面一览

<table>
  <tr>
    <td align="center"><img src="docs/guide/img/01-records.jpg" width="190"><br><sub>训练记录（首页）</sub></td>
    <td align="center"><img src="docs/guide/img/04-picker-push.jpg" width="190"><br><sub>开始训练：日期 + 推/拉/腿</sub></td>
    <td align="center"><img src="docs/guide/img/06-session-one.jpg" width="190"><br><sub>单击候选动作加入本次训练</sub></td>
    <td align="center"><img src="docs/guide/img/10-session-rep12.jpg" width="190"><br><sub>次数 5–15 预设，选了就记下</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/guide/img/14-records-saved.jpg" width="190"><br><sub>记录卡：动作名 + 总容量 + 小表</sub></td>
    <td align="center"><img src="docs/guide/img/21-calendar-month.jpg" width="190"><br><sub>训练日历：年/月/周/日</sub></td>
    <td align="center"><img src="docs/guide/img/24-calendar-day.jpg" width="190"><br><sub>点某天看当天全部记录</sub></td>
    <td align="center"><img src="docs/guide/img/25-stats-top.jpg" width="190"><br><sub>训练统计：只汇总已记录的事实</sub></td>
  </tr>
</table>

> 这些截图记录 v4.6 的操作。v5.1 的设计规则与验收场景见 [设计文档](docs/v5.1/README.md)。
>
> **v5.5.0（2026-12-24 细节更新）**：动作库卡片缩略图、日详情肌图都叠上目标肌高亮；日详情去掉重复部位/图注，组数贴着动作名；肌图+器械缩小、居中、垂直中线对齐；记录首页默认周视图；复盘「管理目标」改成「训练目标」旁的 44px 主题色小扳手；胸/背细分为胸上束、胸中束、背阔肌、菱形肌、斜方肌、竖脊肌，30 个在库动作全部配好「主练+协同」精细预设（推胸带肩前束+肱三头肌等），新增 8 张细分高亮蒙版。详见 [docs/v5.5/README.md](docs/v5.5/README.md)。
>
> **v5.4.1（2026-12-24）**：把「正在更新」弹窗交给 **Codex GPT-6.3 Astra** 按设计总章精修——横向刻度尺进度（41 根刻度 + 0/25/50/75/100）、大号衬线百分比、右侧已下载/总大小/速度、独立估时、单次版本与标题、纸面底部弹窗、完整 8 状态 / 焦点循环 / `inert` / 读屏播报 / 减少动效；并加可读错误文案。详见 [Codex 弹窗设计落地](docs/v5.4/03-Codex-弹窗设计落地.md)。
>
> **v5.4.0（2026-12-24 真机二轮）**：手机 5.3 周图高亮不显示 → 改 Canvas 合成高亮（CSS mask 仅作桌面回退）；浅色动作库堆叠卡不再压黑（深色保留）；记录页在 346–360px 宽度的底栏与其它页对齐；移除选中日期后的「回到X月/本周」按钮（再点已选日期即可取消筛选）；新增**应用内更新进度弹窗**（第一版，5.4.1 由 Codex 精修）。详见 [docs/v5.4/README.md](docs/v5.4/README.md)。
>
> **v5.3.0**：素描 3/4/5/10 月重做（11 月保留旧图）；12 张浮雕透明底、5 个点名部位换图；21 张叶级 mask 重描；日历箭头固定+左右滑；左滑两态；底栏中央色块；日详情等宽去框；动作归属独立格；训练放弃确认；周目标页年鉴化；短杠铃+炭墨 launcher。见 [docs/v5.3/README.md](docs/v5.3/README.md)。
>
> **v5.2.7 及更早**：v5.2.7 补丁修复 native 写后镜像；v5.2.6 删除已确认组确认 + 12 秒撤销；v5.2.4 抽象底栏图标＋杠铃 launcher；v5.2.0 月度题图/拟真浮雕/叶级蒙版/器械图等。验收记录见 [docs/v5.2/README.md](docs/v5.2/README.md)，发版见 [09](docs/v5.2/09-发版记录.md) 起。
>
> **当前交付总览（版本链/完成度/用户更新步骤）**：[docs/v5.2/18-当前交付总览.md](docs/v5.2/18-当前交付总览.md)。

## 功能概览

- **记录页**默认落在周视图（也可切年/月）；月份/周标题处可左右滑切周期，箭头位置固定（1 位/2 位月份不位移）。首页一日一条，展示部位、有效动作数、已知时长和组数；左滑一次到位露出删除，不逐像素挤压文字。点整行可查看各场次组表，双侧短条按动作定位，多选日期可复制为纯文本。
- **开始训练**时选日期和推、拉、腿、补强预设或自定义部位。
- **训练中**：
  - 在「加动作」候选区单击追加。训练按加入顺序保存，可长按纠序、左滑退回。
  - 点有效底稿行即可确认并展开。空组展开后可用 5–15 次快选或自定义次数。重量和 RIR 可边填边存。
  - 组数自定义（加一组 / 删除该组）；顶部实时计时 + 本次汇总；左上垃圾桶「放弃本次训练」经确认后清稿、不进记录（X 仍为暂存离开）
  - 点动作名可进动作详情（单位 / 历史最大容量 / 容量趋势 / 历史记录）
- **单位**：`kg` / `lbs` / `片`，切换全局生效（历史记录同步重算）
- **动作详情**：改单位、独立「肌群归属」格（目标肌群局部图 + 主题高亮 + 调整入口）、历史最大容量、容量趋势折线、按天历史记录
- **器械**支持抓手版侧平举机、旧记录补选和同机历史。界面上以纯器械图选择（无可见器械名）；无记录留中性空框；旧记录无器械关联时保留为未记录。
- **复盘**可编辑肌群周目标，查看主目标与协同组数、来源场次与统计（动作趋势已移除）；「训练目标」旁的小扳手进目标管理；周覆盖使用正/背全身拟真浮雕 + 叶级/细分蒙版，高亮随主题 accent 变（Canvas 合成，Android WebView 也显示）；每个训练部位详情有局部浮雕。
- **月度题图**：1–12 月各一张不同的解剖素描；3/4/5/10 月为 v5.3 重做的带动作语境图（前平举/侧平举/后斜背展/髋铰链），11 月保留旧图；12 月保留已认可的肩背图。
- **动作库**：卡片显示带目标肌高亮的局部缩略图 + 部位/肌群 + 动作名，不再把历史最大容量/日期/组串塞进列表。
- **肌群细分与个人预设**：胸→胸上束/胸中束；背→背阔肌/菱形肌/斜方肌/竖脊肌；另含肩前/中/后束、肱二/三头肌、腹直肌、股四头肌、腘绳肌、小腿。30 个在库动作全部有「主练 + 协同」预设（如上斜推胸=胸上束，带肩前束/肱三头肌协同；开肘划船=菱形肌，带肩后束/斜方肌/肱二头肌协同）；自定义归属仍优先。
- **数据规则**：同名即同一动作；PR 只比同机同单位；未标器械独立成组；补选器械/单位会重算 PR；同日按 openedAt 排序。
- **自动备份**：结束训练后静默写一份 JSON 到手机 `Download/GymPlanner备份/`（保留最近 7 份）
- **PR**：整表重算（删除记录 / 改单位 / 导入后都会重算）
- **设置**包含六套配色、亮暗模式、备份与恢复、检查更新。首页更新提示可关闭或稍后处理；点「立即更新」后弹「正在更新」进度窗（横向刻度尺/百分比/已下载/总大小/速度/剩余时间），下载完成拉起 Android 系统安装确认。

## 目录结构

```
index.html            入口（WebView 直接加载）
data.js               版本常量、部位、预设动作词库、训练日预设
atlas.js              v5.3 月度素描/全身浮雕/局部浮雕/蒙版映射（主题高亮用；旧 v5.2 仅存档）
store.js              数据模型 v4、草稿/记录、单位、按天归并、统计、PR、自动备份、版本比较
screens.js            各界面渲染（记录 / 训练 / 汇总 / 详情 / 日历 / 统计 / 检查更新 …）
review.js / review.css        周目标、肌群归属、形态图与组数来源
settings.js / settings.css    主题、备份恢复和更新入口
interactions.js       长按拖拽、左滑、边缘堆叠等手势
ui.js / main.js       基础组件、图标、路由
styles.css            主题 token、年鉴纸面与内页样式
assets/v5.3/          v5.3 资产：12 张月度素描、12 张透明底浮雕、21 张叶级 mask、manifest、sha256（v5.2 留仓库作历史，不再打包）
test.js / test-body.js        数据层测试
test-ui.js / test-ui-body.js  界面集成测试（jsdom）
android/
  AndroidManifest.xml           权限（VIBRATE / INTERNET / REQUEST_INSTALL_PACKAGES）+ 组件声明
  java/com/cjy/gymplanner/
    MainActivity.java           WebView 壳 + JS 桥（存储 / 备份 / 剪贴板 / 查更新 / 下载安装）
    ApkProvider.java            只读 ContentProvider：把更新包交给系统安装器
build-apk.ps1 / build-apk.sh   无 Gradle 构建脚本（版本号读自 data.js）
AGENTS.md             给新的 AI 会话 / 协作者的工程说明（架构、约定、测试、发版流程）
docs/                 设计稿、使用指南、演示视频脚本（大文件与缓存已 gitignore）
```

## 本地运行

浏览器直接打开 `index.html` 即可（无需服务器、无需安装依赖）。网页预览下「检查更新」走 GitHub API 的 `fetch`，只能打开发布页，安装请用安卓端。

## 测试

```bash
# 数据层（无需依赖）
node test.js

# 界面集成测试（需要 jsdom）
# 方式一：在本目录 npm i -D jsdom 后
NODE_PATH=./node_modules node test-ui.js
# 方式二：NODE_PATH 指向已安装 jsdom 的 node_modules
```

## 构建 APK 与发版

需要 JDK 17、Android SDK（build-tools 34.0.0、platforms/android-34）。工具链默认在 `C:/Users/CJY/AndroidDev`，可用环境变量 `ANDROID_DEV` / `JDK_HOME` / `SDK_HOME` / `GYM_KEYSTORE` 覆盖。

```bash
bash build-apk.sh
# PowerShell 下可使用 ./build-apk.ps1
# 产物：dist/FormAtlas-v<APP_VERSION>.apk
```

- **版本号唯一来源**：`data.js` 顶部的 `APP_VERSION` / `APP_VERSION_CODE`（构建脚本、APK、应用内检查更新都读它）
- **发版**：更新 `data.js` 版本、运行测试、构建并验证签名，再提交并推送。先上传 APK 到草稿 Release，随后发布为正式版供应用内更新读取。
- 签名 keystore 必须固定（默认 `%ANDROID_DEV%/keys/gym.keystore`），同一签名才能覆盖安装、保留数据

完整工程说明（给新会话 / 协作者）见 **[AGENTS.md](AGENTS.md)**。

## 文档

- 工程说明（架构 / 约定 / 发版 / 踩坑）：[AGENTS.md](AGENTS.md)
- v4 记录逻辑设计稿：[docs/design-v4-weight-free-log.md](docs/design-v4-weight-free-log.md)
- v5.2 反馈/修复/资产记录：[docs/v5.2/README.md](docs/v5.2/README.md)
- v5.3 反馈/重构/资产与设计记录：[docs/v5.3/README.md](docs/v5.3/README.md)
- v5.4 真机二轮修复与下载进度：[docs/v5.4/README.md](docs/v5.4/README.md)
- 演示视频工程：[docs/video/README.md](docs/video/README.md)
- 使用指南：[docs/guide/README.md](docs/guide/README.md)
