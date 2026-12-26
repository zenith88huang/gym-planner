# 修身策 v5.7.0 · 弹性透镜与训练图片分享

[下载签名 APK](https://github.com/zenith88huang/gym-planner/releases/download/v5.7.0/FormAtlas-v5.7.0.apk) · [版本发布页](https://github.com/zenith88huang/gym-planner/releases/tag/v5.7.0) · [上一版](../v5.6/README.md)

Android 8.0 起，应用 ID `com.cjy.gymplanner`，版本代码 33。沿用 v5.6.0 的证书和 v4 存档结构。升级前可在「设置」先做一次备份。

## 操作与视觉

- **底栏与页面**　记录、复盘、开始训练、动作库、设置的顺序固定。按压时透镜收缩，松开后回弹，快速换栏时从当前位置继续移动。[透镜](../../lens.js)和[高光](../../lens.css)只装饰选中层，按钮和文字保留原有热区。
- **内容反馈**　页面进退、浮层、日历翻页、训练确认、肌群与动作卡片使用[局部动效](../../feedback.css)。周统计柱顶使用 3px 圆角，矮柱按高度收紧，零值只画刻度。录入和存档不等待动画结束。
- **外观**　支持深浅主题和配色。可在设置中减少动态效果或降低透明度，也响应浏览器支持的相应系统偏好。
- **日记录**　左滑后，上方图片图标打开预览，下方垃圾桶保留确认。右滑收起。原来勾选多日复制文字的功能不变。

| 复盘 | 统计 | 肌群 | 外观 |
| --- | --- | --- | --- |
| ![复盘](evidence/review-390-light.png) | ![周柱顶](evidence/stats-390-light.png) | ![肌群](evidence/muscle-390-light.png) | ![外观](evidence/settings-390-light.png) |

## 图片里有什么

[左滑操作](evidence/swipe-390-light.png) · [深色预览](evidence/bridge-320-dark.png) · [浅色 PNG](evidence/export-390-light.png) · [深色 PNG](evidence/export-320-dark.png)

[图片生成](../../share.js)使用被操作日卡的全部场次。同日同名动作沿用历史页的器械分组，逐组展示原单位、重量或自重、次数及 RIR。负重容量折算为公斤，自重次数和片次分列。未识别的器械用编号区别。不会带入其他日期、备注、内部标识或备份。自定义动作名按原记录显示，请在分享前确认。

- 本地离线生成，普通记录为单张 PNG，宽 800 像素。长记录按组续页，单张最高 3500 像素，最多 24 张。Android 端单张上限 4 MiB，整批上限 32 MiB。超限提示失败，避免只导出前半段。
- 在 Android 选择「保存图片」时，单张选择文件，多张选择目录。选择「系统分享」时由系统打开接收应用列表，用户自行选择。[原生导出](../../android/java/com/cjy/gymplanner/RecordShareExport.java)通过[只读文件提供器](../../android/java/com/cjy/gymplanner/RecordShareProvider.java)临时授权。分享缓存位于应用私有目录，超过 12 小时后在启动或下一次导出时清理。未增加权限。
- 应用不会自动上传或发送，不把打开分享面板当作发送成功。网页端可下载当前页，系统分享按钮按浏览器的文件分享能力显示。

## 验收记录

以下均使用模拟数据。截图来自 APK 解包页面的 Edge 移动视口，深色预览使用模拟 Android 桥。系统选择器未在真机上截取。

| 范围 | 本版结果 |
| --- | --- |
| 数据与 DOM | 268 项数据测试、355 项界面测试通过。包含组来源、复制、容量、PR、柱顶、分享数据及删除隔离。 |
| [渲染明细](evidence/checks.json) | 16 个页面或状态 × 320、360、390 宽 × 深浅色，共 96 项。未发现检测范围内的横向溢出、按钮文字截断、缺图或页面异常。次数和 RIR 热区高 48px。另验训练候选退回和混合器械历史。 |
| [连点与导出明细](evidence/share.json) | 320 深色与 390 浅色各连续切栏 9 次，间隔 85ms，最终中心偏差均为 0px。减少动态效果后无残余动画。左右滑、触摸取消、删除确认与取消、勾选其他日后导出、系统返回、空记录、编码失败及模拟取消均通过。 |
| PNG | 2 场 4 动作 15 组生成 800 × 2216 图片，含 1863 kg、自重 27 次及 108 片次。网页下载与桥接传输字节一致。185 组长记录生成 4 张，最后一组可见。 |
| 旧版兼容 | 由 v5.6.0 APK 页面生成模拟存档，以模拟原生桥冷启动新版。正常环境和缺少 ResizeObserver、Element.animate、matchMedia 的环境均保留记录、草稿和复制结果，预览不写档，损坏备份被拒绝。 |
| Android | API 34 编译通过。主机 JVM 使用模拟系统接口验证单张和四张保存、取消、传输顺序、错误输入、分享 Intent 与只读授权。两版 APK 包名、证书、权限一致。签名与 4 字节对齐检查通过，包内 76 个资源与本次构建源文件一致。 |

**尚未实机验证**　未连接真机或模拟器。设备验收时请用测试档覆盖安装 v5.6.0，核对记录和未完成草稿，检查长按、键盘、震动、连续记组和低端 WebView 流畅度。分别打开单张和多张保存、取消分享并返回，再用测试接收应用核对每张图片的读取权限及顺序。各接收应用对多图的支持可能不同。

## 复跑

在仓库根目录安装开发依赖。将 `EDGE_BIN` 指向本机 Edge 或 Chromium 可执行文件。默认测试当前源码，设置 `APP_INDEX` 后可改测 APK 解包后的 `assets/index.html`。升级测试需要将 `OLD_INDEX` 指向 v5.6.0 APK 解包后的同名文件。解包时保留完整 assets 目录。

```sh
npm install --no-save --no-package-lock --ignore-scripts jsdom@26.1.0 playwright-core@1.57.0
node test.js
node test-ui.js
node docs/v5.7/test-render.cjs
node docs/v5.7/test-browser.cjs
node docs/v5.7/test-upgrade.cjs
```

[构建方法](../../README.md#开发与测试) · `FormAtlas-v5.7.0.apk` · 61,754,048 字节

SHA-256 `e4ce7a258908b76920568cae2b1381a4865ef91b1eda1301ec11db46d0c82659`
