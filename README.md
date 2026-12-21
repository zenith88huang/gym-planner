# GymPlanner · 健身训练记录 App

自用的 Android 健身记录 App：**重量为自变量、次数浮动，记录是核心**。不做计划板、不给加重建议，只把每次训练记清楚。

- 纯前端（原生 JS + CSS，无框架、无后端、无外部依赖），数据存本机 `localStorage` / 原生桥接
- Android 壳为单 Activity WebView，**不依赖 Gradle**，bash 脚本直接出 APK
- 当前版本：**v4.8.0**（versionCode 17）｜[下载 APK](https://github.com/zenith88huang/gym-planner/releases/latest)
- 应用内自带「检查更新」：发现有新版本时自动下载并唤起系统安装

## 界面一览

<table>
  <tr>
    <td align="center"><img src="docs/guide/img/01-records.jpg" width="190"><br><sub>训练记录（首页）</sub></td>
    <td align="center"><img src="docs/guide/img/04-picker-push.jpg" width="190"><br><sub>开始训练：日期 + 推/拉/腿</sub></td>
    <td align="center"><img src="docs/guide/img/06-session-one.jpg" width="190"><br><sub>双击候选动作加入本次训练</sub></td>
    <td align="center"><img src="docs/guide/img/10-session-rep12.jpg" width="190"><br><sub>次数 5–15 预设，选了就记下</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/guide/img/14-records-saved.jpg" width="190"><br><sub>记录卡：动作名 + 总容量 + 小表</sub></td>
    <td align="center"><img src="docs/guide/img/21-calendar-month.jpg" width="190"><br><sub>训练日历：年/月/周/日</sub></td>
    <td align="center"><img src="docs/guide/img/24-calendar-day.jpg" width="190"><br><sub>点某天看当天全部记录</sub></td>
    <td align="center"><img src="docs/guide/img/25-stats-top.jpg" width="190"><br><sub>训练统计：只汇总已记录的事实</sub></td>
  </tr>
</table>

> 截图来自 `docs/guide/img/`（v4.6 界面；后续版本新增的「检查更新」入口在首页右上角备份按钮里）。

## 功能概览

- **记录页（首页）**：按天归并成一张卡，卡内直接展开每个动作的 重量 / 次数 / RIR 小表；右上角方框可跨日期多选「复制」为纯文本
- **开始训练**：选日期（默认今天，可补录）+ 推 / 拉 / 腿预设或自定义部位
- **训练中**：
  - 清单只显示动作名，**双击**激活成记录卡，卡片顺序 = 双击顺序（可长按拖动重排、左滑退回）
  - 次数 5–15 预设框，选了就算记下（自重动作重量 0 也成立）；重量、RIR 可选填，边填边存
  - 组数自定义（加一组 / 删除该组）；顶部实时计时 + 本次汇总
  - 点动作名可进动作详情（单位 / 历史最大容量 / 容量趋势 / 历史记录）
- **单位**：`kg` / `lbs` / `片`，切换全局生效（历史记录同步重算）
- **动作详情**：改单位、历史最大容量、容量趋势折线（横轴为次数，每个点标重量）、按天历史记录
- **日历视图**：年 / 月 / 周 / 日，标出训练日，点某天看当天记录
- **统计视图**：累计组数 / 容量、部位分布、近 8 周训练次数、近 6 月训练天数、常练动作、纪录
- **自动备份**：结束训练后静默写一份 JSON 到手机 `Download/GymPlanner备份/`（保留最近 7 份）
- **PR**：整表重算（删除记录 / 改单位 / 导入后都会重算）
- **检查更新**：首页右上角备份按钮 → 弹层顶部「检查更新」；有新版本时弹窗显示更新说明，点「立即更新」自动下载 APK 并唤起系统安装（首次需允许「安装未知应用」，安装弹窗点一次「安装」）

## 目录结构

```
index.html            入口（WebView 直接加载）
data.js               版本常量、部位、预设动作词库、训练日预设
store.js              数据模型 v4、草稿/记录、单位、按天归并、统计、PR、自动备份、版本比较
screens.js            各界面渲染（记录 / 训练 / 汇总 / 详情 / 日历 / 统计 / 检查更新 …）
interactions.js       长按拖拽、左滑、边缘堆叠等手势
ui.js / main.js       基础组件、图标、路由
styles.css            深色玻璃拟态样式
test.js / test-body.js        数据层测试
test-ui.js / test-ui-body.js  界面集成测试（jsdom）
android/
  AndroidManifest.xml           权限（VIBRATE / INTERNET / REQUEST_INSTALL_PACKAGES）+ 组件声明
  java/com/cjy/gymplanner/
    MainActivity.java           WebView 壳 + JS 桥（存储 / 备份 / 剪贴板 / 查更新 / 下载安装）
    ApkProvider.java            只读 ContentProvider：把更新包交给系统安装器
build-apk.sh          无 Gradle 构建脚本（版本号读自 data.js）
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
# 产物：dist/GymPlanner-v<APP_VERSION>.apk
```

- **版本号唯一来源**：`data.js` 顶部的 `APP_VERSION` / `APP_VERSION_CODE`（构建脚本、APK、应用内检查更新都读它）
- **发版**：改 `data.js` 版本 → 跑测试 → `bash build-apk.sh` → 提交并推送 → 在 GitHub 创建 Release 并上传 `dist/GymPlanner-v<版本>.apk`（应用内更新读 `releases/latest`，必须是非 draft、非 prerelease 且带 `.apk` 资产）
- 签名 keystore 必须固定（默认 `%ANDROID_DEV%/keys/gym.keystore`），同一签名才能覆盖安装、保留数据

完整工程说明（给新会话 / 协作者）见 **[AGENTS.md](AGENTS.md)**。

## 文档

- 工程说明（架构 / 约定 / 发版 / 踩坑）：[AGENTS.md](AGENTS.md)
- 设计稿（现行）：[docs/design-v4-weight-free-log.md](docs/design-v4-weight-free-log.md)
- 演示视频工程：[docs/video/README.md](docs/video/README.md)
- 使用指南：[docs/guide/README.md](docs/guide/README.md)
