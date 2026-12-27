# v5.9.1 · 修复训练长图保存与分享

[下载签名 APK](https://github.com/zenith88huang/gym-planner/releases/download/v5.9.1/FormAtlas-v5.9.1.apk) · [发布记录](https://github.com/zenith88huang/gym-planner/releases/tag/v5.9.1)

v5.9.0 可预览训练长图，但 Android 接收 PNG 时仍使用旧版 3500 像素的高度上限。补丁把 Android 与导出页面的上限对齐到 8192 像素。图片仍宽 800 像素，单张最多 4 MiB，整批最多 32 MiB、24 张。保留版式、肌群缩略图、自动同步及已有数据。

8 个动作、27 组的模拟训练生成 800 × 3594 像素 PNG。v5.9.0 的 Java 接收器拒绝该文件，v5.9.1 的真实 Java 类接收成功，并通过单图保存、系统分享、取消及多图路径。边界验证接受 8192 像素，拒绝超高、错误宽度、坏文件头及超 4 MiB 的 PNG。测试在 JVM 上运行，Android 系统入口由替身提供，vivo 真机的保存和系统分享仍待复测。

复现脚本见 [模拟长图](export-fixture.cjs) 和 [Java 回归](test-native.py)。从仓库根目录运行，需 Node.js、playwright-core、Edge、Python、Pillow、JDK 17 和 Android SDK 34。设置 `EDGE_BIN`、`QA_PNG` 为浏览器与输出 PNG 的路径。默认加载项目页面，可通过 `APP_INDEX` 指向解包页面。

```powershell
node docs/v5.9.1/export-fixture.cjs
python docs/v5.9.1/test-native.py $env:QA_PNG
```

包名及签名不变，versionCode 从 35 升到 36。APK SHA-256 为 `3543bd2cc4d5e8ca10baf10515ac540fbb135cefcfbb04ff7d46b6a7b14d9e52`。
