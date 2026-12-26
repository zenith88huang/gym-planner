# 修身策 · Form Atlas

一款数据留在本机的 Android 训练年鉴。训练时单手记组，回看时按日期、动作、器械和肌群追溯记录。

**v5.6.0 · Android 8.0 及以上**　[下载 APK](https://github.com/zenith88huang/gym-planner/releases/download/v5.6.0/FormAtlas-v5.6.0.apk) · [最新发布](https://github.com/zenith88huang/gym-planner/releases/latest) · [本版说明与验收](docs/v5.6/README.md)

已安装旧版时可从「设置 → 检查更新」进入系统安装器。沿用 GymPlanner 应用 ID 和签名，可覆盖升级。训练记录和草稿使用原有的 v4 存档格式。

## 本版界面

以下为 v5.6.0 本地页面使用模拟数据的 Edge 移动视口截图。点击图片可看原图。

| 周记录 | 训练录入 | 按日回看 | 动作库 · 深色 |
| :---: | :---: | :---: | :---: |
| ![周视图与主练覆盖](docs/v5.6/evidence/records-390-light.png) | ![行内编辑重量次数与 RIR](docs/v5.6/evidence/session-390-light.png) | ![同日不同器械的组表](docs/v5.6/evidence/history-390-light.png) | ![深色主题与高亮缩略图](docs/v5.6/evidence/main-390-dark.png) |

## 从一场训练开始

1. 在「动作库」按部位添加动作。可按名称或拼音首字母搜索，动作详情里可改单位和肌群归属。
2. 点底栏中间的「开始训练」，选择日期和推、拉、腿、补强或自定义部位。单击候选动作按顺序加入。长按纠序，左滑可退回候选。
3. 点有有效次数的底稿行确认该组并展开编辑。空组可快选 5–15 次或自行输入，支持重量、RIR 和新增组。左上角关闭可暂存，继续训练时恢复。结束后点右上角确认保存。
4. 打开「记录」看本周覆盖，点日期筛选，再点一次取消。点日条目可按场回看和补选器械。勾选日期能复制训练文本。
5. 在「复盘」查看周目标和统计，点扳手管理目标。主练与协同分别列出，可追溯到场次。

**同日换机**时，动作历史保留各组来源和原单位，组号按当天顺序连续。复制时按来源分行。公斤与磅在统计中统一折成公斤，片次按器械画趋势，自重单列次数。个人纪录（PR）按同名、同机、同单位比较，未标器械的旧记录单独比较。手动修改动作单位会影响历史和草稿，只改单位标签，重量数值沿用原值。

## 备份与恢复

在「设置」可导出 JSON 或选择备份恢复。恢复会替换当前数据和草稿，确认前请核对数量。保存训练后，Android 10 及以上自动备份到 `Download/GymPlanner备份/`，早期系统写入应用外部文件目录的 `auto-backup`，保留最近七份。

## 开发与测试

浏览器打开 [index.html](index.html) 即可预览。原生 JavaScript 和 CSS 运行于单 Activity WebView，原生桥负责文件、系统交互及应用内更新。网页预览通过发布页下载。

在项目根目录使用 Node.js 运行以下命令。DOM 测试需要 jsdom，已有依赖时也可设置 `NODE_PATH`。

```sh
node test.js
npm install --no-save --no-package-lock --ignore-scripts jsdom@26.1.0
node test-ui.js
```

渲染复核、手势和设备测试见[本轮验证记录](docs/v5.6/README.md)。构建需要 JDK 17、Android SDK 34 与 build-tools 34.0.0。通过 `JDK_HOME`、`SDK_HOME`、`GYM_KEYSTORE` 指定本地工具和签名文件，使用原签名构建覆盖安装包。版本取自 [data.js](data.js)。

```powershell
./build-apk.ps1
```

Bash 环境可用 `bash build-apk.sh`。产物为 `dist/FormAtlas-v<版本>.apk`。

## 文档索引

- [工程入口](AGENTS.md) · [v5.6 变更与实测](docs/v5.6/README.md) · [UI 研究、许可与筛选流程](docs/v5.6/UI研究与取舍.md)
- [设计宪章](docs/v5.1/01-设计宪章.md) · [设计锚点](docs/v5.1/02-设计锚点.md) · [补充讨论](docs/v5.1/10-讨论锚点记录.md) · [验收清单](REQUIREMENTS_CHECKLIST.md)
- 历史版本　[v5.5](docs/v5.5/README.md) · [v5.4](docs/v5.4/README.md) · [v5.3](docs/v5.3/README.md) · [v5.2](docs/v5.2/README.md) · [v5.1](docs/v5.1/README.md)
- 早期资料　[v4 记录设计](docs/design-v4-weight-free-log.md) · [旧版图文指南](docs/guide/README.md) · [演示工程](docs/video/README.md)
