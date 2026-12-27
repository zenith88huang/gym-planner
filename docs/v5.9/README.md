# v5.9.0 · 高清训练长图

[下载签名 APK](https://github.com/zenith88huang/gym-planner/releases/download/v5.9.0/FormAtlas-v5.9.0.apk) · [发布记录](https://github.com/zenith88huang/gym-planner/releases/tag/v5.9.0)

左滑当天训练记录，点图片图标。默认生成一张 800 像素宽的 PNG，保留当天各场训练的动作、器械和训练组。每个动作标题右侧显示对应的主练肌群缩略图，使用原有浮雕底图和主题高亮。长标题在预留宽度内换行，表格、字号和行高沿用原样。

当单图超出约 8192 像素高度或遇到图像编码限制时，导出会自动分页。预览提示张数，可逐页浏览。Android 两个按钮分别保存到本机和打开系统分享面板。

![浅色训练长图预览](preview-light.png) ![深色训练长图预览](preview-dark.png)

## 验收

- 数据 279 项、DOM 359 项、v5.8 训练快照与 MCP 集成回归通过。
- 离线 Edge 在 320 像素深色和 390 像素浅色下，100 组输出一张 PNG，185 组输出两张且保留末组。检查长标题换行、肌群蒙版、下载，以及模拟 Android 桥的保存、分享、取消和失败恢复。
- APK 77 个资源与构建源码逐项核对。包名和签名与 v5.8.0 一致，versionCode 为 35。Android 真机的系统分享、相册写入和覆盖安装尚未实测。

APK SHA-256 为 `41dc44052e2c8ed51f46f452a3cf5d791b9576b1670d05af8fd4685744756217`。
