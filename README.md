# 修身策 · Form Atlas

一款以本机存储为主的 Android 训练年鉴。训练时单手记组，回看时按日期、动作、器械和肌群追溯记录。

**v5.13.0 · Android 8.0 及以上**　[下载签名 APK](https://github.com/zenith88huang/gym-planner/releases/download/v5.13.0/FormAtlas-v5.13.0.apk) · [最新正式发布](https://github.com/zenith88huang/gym-planner/releases/latest) · [使用说明与验收](docs/v5.13/README.md)

已安装旧版时可从「设置 → 检查更新」进入系统安装器。沿用 GymPlanner 应用 ID 和签名，可覆盖升级。训练记录和草稿使用原有的 v4 存档格式。

## 日常记录

在「记录 → 日常记录」保存晨重、饮食、围度与体型进展照。体型照片支持七种体位，从相册一次最多选七张，分配体位后保存。打开已保存的照片，按住对比按钮查看更早最近的同体位照片。饮食与体型照片默认使用原画质，可选节省空间，按类别授权电脑同步。[体型照片使用说明](docs/v5.13/README.md)

在「设置 → 相册原图」一次开启自动归档。符合条件的相册原画质照片在保存后自动排队，电脑确认收到后，首页会在满 10 张或最早一张已等满 7 天时显示轻提示。点「清理」直接进入 Android 系统批量回收确认。也可在设置中提前清理。无需后台常驻或新增权限。

## 训练记录同步到电脑

Android 10 及以上可在「设置 → 电脑同步」开启自动生成训练快照，默认关闭。开启时生成首份，以后保存、修改、删除训练或恢复存档时更新。训练快照排除草稿和外观偏好。日常记录及照片按独立授权加入，照片按内容去重，最多七份轻量索引共用媒体。完整备份和勾选复制继续可用。

v5.9.2 起，快照包含每场训练的记录时长及封顶标志。升级后打开 App，已开启同步的设备会自动补传存档中已有的时长。

手机用 Syncthing-Fork 只发送 `Download/AtlasTraining`，电脑只接收。两端上线后可补传，电脑上的 Codex 通过只读接口按需查询。手机显示的生成时间仅代表本机写入。升级时请先更新[电脑接收器与同步规则](tools/training/README.md)。仅相册归档需要额外授权回执目录。

## 本版界面

五栏导航使用随按压和切换形变的弹性透镜。日历、训练确认、复盘图表、动作库和浮层沿用同一套反馈。周统计柱顶保留 3px 圆角。可在「设置 → 外观」分别减少动态效果、降低透明度。

| 周记录 | 训练录入 | 左滑记录 | 动作库 · 深色 |
| :---: | :---: | :---: | :---: |
| ![周视图与主练覆盖](docs/v5.7/evidence/records-390-light.png) | ![行内编辑重量次数与 RIR](docs/v5.7/evidence/session-390-light.png) | ![图片操作在删除上方](docs/v5.7/evidence/swipe-390-light.png) | ![深色主题与高亮缩略图](docs/v5.7/evidence/main-390-dark.png) |

截图来自 v5.7.0 APK 解包后的页面，使用 Edge 移动视口和模拟数据。

## 把一天的训练分享给朋友

在「记录」左滑一条日记录，点删除按钮上方的图片图标。默认导出一张高清长图，动作标题右侧带主练肌群缩略图。超过单图限制时预览会提示分页。预览后可保存或打开系统分享，也可继续勾选日期复制文字。

图片仅包含该日记录，同日多场一起展示。生成过程在本机完成，其他勾选日期、备注和设备标识不会进入图片。自定义动作名会出现在图中，分享前请检查预览。

[查看浅色样图](docs/v5.7/evidence/export-390-light.png) · [深色样图](docs/v5.7/evidence/export-320-dark.png) · [窄屏预览](docs/v5.7/evidence/bridge-320-dark.png)

## 从一场训练开始

1. 在「动作库」按部位添加动作。可按名称或拼音首字母搜索，动作详情里可改单位和肌群归属。
2. 点底栏中间的「开始训练」，选择日期和推、拉、腿、补强或自定义部位。单击候选动作按顺序加入。长按纠序，左滑可退回候选。
3. 点有有效次数的底稿行确认该组并展开编辑。空组可快选 5–15 次或自行输入，支持重量、RIR 和新增组。左上角关闭可暂存，继续训练时恢复。结束后点右上角确认保存。
4. 打开「记录」看本周覆盖，点日期筛选，再点一次取消。点日条目可按场回看和补选器械。勾选日期能复制训练文本。
5. 在「复盘」查看周目标和统计，点扳手管理目标。主练与协同分别列出，可追溯到场次。

**同日换机**时，动作历史保留各组来源和原单位，组号按当天顺序连续。复制时按来源分行。公斤与磅在统计中统一折成公斤，片次按器械画趋势，自重单列次数。个人纪录（PR）按同名、同机、同单位比较，未标器械的旧记录单独比较。手动修改动作单位会影响历史和草稿，只改单位标签，重量数值沿用原值。

## 备份与恢复

在「设置」可导出完整备份或选择备份恢复。有照片时导出含附件的 ZIP，无照片时使用 JSON。恢复会替换当前数据和草稿，确认前请核对数量。保存训练后，Android 10 及以上自动备份到 `Download/GymPlanner备份/`，早期系统写入应用外部文件目录的 `auto-backup`，保留最近七份。

## 开发与测试

浏览器打开 [index.html](index.html) 即可预览。原生 JavaScript 和 CSS 运行于单 Activity WebView，原生桥负责文件、系统交互及应用内更新。网页预览通过发布页下载。

在项目根目录使用 Node.js 运行以下命令。DOM 测试需要 jsdom，已有依赖时也可设置 `NODE_PATH`。

```sh
node test.js
npm install --no-save --no-package-lock --ignore-scripts jsdom@26.1.0
node test-ui.js
```

渲染复核、手势和升级测试见[本轮验证记录](docs/v5.8/README.md)。构建需要 JDK 17、Android SDK 34 与 build-tools 34.0.0。通过 `JDK_HOME`、`SDK_HOME`、`GYM_KEYSTORE` 指定本地工具和签名文件，构建环境需安全注入 `FORM_ATLAS_SIGNING_PASSWORD`。覆盖安装须使用原签名。版本取自 [data.js](data.js)。

```powershell
./build-apk.ps1
```

Bash 环境可用 `bash build-apk.sh`。产物为 `dist/FormAtlas-v<版本>.apk`。

## 文档索引

- [工程入口](AGENTS.md) · [v5.12 相册自动归档](docs/v5.12/README.md) · [v5.11 原画质与增量同步](docs/v5.11/README.md) · [v5.10 日常记录](docs/v5.10/README.md) · [v5.9.2 时长同步](docs/v5.9.2/README.md) · [v5.9.1 保存与分享修复](docs/v5.9.1/README.md) · [v5.9 变更与实测](docs/v5.9/README.md) · [v5.8 变更与实测](docs/v5.8/README.md) · [v5.7 变更与实测](docs/v5.7/README.md) · [v5.6 变更与实测](docs/v5.6/README.md) · [UI 研究、许可与筛选流程](docs/v5.6/UI研究与取舍.md)
- [设计宪章](docs/v5.1/01-设计宪章.md) · [设计锚点](docs/v5.1/02-设计锚点.md) · [补充讨论](docs/v5.1/10-讨论锚点记录.md) · [验收清单](REQUIREMENTS_CHECKLIST.md)
- 历史版本　[v5.5](docs/v5.5/README.md) · [v5.4](docs/v5.4/README.md) · [v5.3](docs/v5.3/README.md) · [v5.2](docs/v5.2/README.md) · [v5.1](docs/v5.1/README.md)
- 早期资料　[v4 记录设计](docs/design-v4-weight-free-log.md) · [旧版图文指南](docs/guide/README.md) · [演示工程](docs/video/README.md)
