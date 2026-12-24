# 修身策 Form Atlas · v5.3 视觉交付

直接打开 [离线校样](index.html)。选择 390 / 320、六套主题和浅深模式。切换会重载示例数据。整包相对路径，原型无需服务器、网络、外部字体或库。theme.js 只供校样，取色来自 settings.js。

## 01　短杠铃与肩背

推荐 [A 短杠铃](brand/bar.svg)。外片与主片留缝，切角压低器械的圆润感，18px 看得到两侧负重。握杆横线也出现在周目标区间两端之间。[B 肩背](brand/back.svg) 轮廓更有身体感，56px 成立，缩小后容易读成举手的人。A 的代价是通用性高，靠“修身策”中文题字建立识别。保持首页月历、年号、月度插画及 A33/A34/A42 分工。

把 bar.svg 全文内联为 ui.js 的 SEAL_MARK 字符串，保留 currentColor，追加 [mark.css](brand/mark.css)。原 60px 圆框内只有 28px 图形，改为无框 56px 画布，页眉 18px。对照 [双候选](brand/390-light-teal.png)、[首页](brand/home-320-dark.png)、[已保存](brand/saved-390-light.png)。

## 02　启动图标

[108 和 48 像素圆角、圆形预览](brand/launcher.png) 从左至右按尺寸分组。图形 108 坐标，中心 (54,54)，最远顶点距离约 31.1，小于安全半径 33。

|方案|背景|杠铃|取舍|
|---|---|---|---|
|炭墨 · 首选|#25272B|#FFF3DC|高反差，米白呼应纸面，能与六套主题共用|
|原纸|#EADCC2|#292A30|更像年鉴，浅壁纸上外缘较弱|
|铁锈|#883F30|#FFF2DD|辨识快，偏向赤陶主题|

Android 资源均在 brand 下。将 colors.xml 条目并入 res/values，ink_foreground.xml 放 res/drawable，ic_launcher.xml 供 mipmap-anydpi-v26 使用。换色时同时更换背景与前景引用，linen / oxide 同理。SVG 是平面预览，前景 XML 透明。实际桌面缩放及掩模需真机复核。

```svg
<path fill="#FFF3DC" d="M24,46 L27,43 H31 V65 H27 L24,62 Z M35,36 L38,33 H44 V50 H64 V33 H70 L73,36 V72 L70,75 H64 V58 H44 V75 H38 L35,72 Z M77,43 H81 L84,46 V62 L81,65 H77 Z"/>
```

## 03　底栏

[可点示例和 SVG](tab-center/index.html) · [320 浅](tab-center/320-light-teal.png) · [390 深](tab-center/390-dark-clay.png)。截图上排开始、下排继续。示例点击中央切换草稿标签，正式环境沿用 tabBarHTML、bindTabBar 与 state.draft，保留 startBtn 和 aria-current。

只需在现有样式之后加载 [center.css](tab-center/center.css)。当前源码末尾也有整键实心样式，建议合并时移除那一段，交付 CSS 已显式抵消其背景、阴影和外边距。50×33 圆角色块只包住原 SVG，使用 --accent 与 --on-accent 反白，四字标签独立，五栏同基线。320 / 390 下每键宽 64 / 78，高至少 56。选中训练时加下划线，避免混淆常驻主操作和当前页。

## 04　管理周目标

Stitch 的 Try now 跳转 Google 登录页，当前会话无登录态，插件目录也无可用入口。本页自主设计，无 Stitch 项目或生成截图。

[原型](goals/index.html) · [App 样式 390 深](goals/app-390-dark.png) · [320 浅](goals/app-320-light.png) · [整理](goals/sort-320-dark-teal.png) · [添加](goals/add-390-light-teal.png) · [编辑](goals/edit-320-light-teal.png)

题字、横线和右对齐衬线数字沿用首页层级。中列是各周通用的目标上下限，短杠两端对应数字，不表示完成度。刻度从零起，上限至少 16，向上取 4 的倍数。极端大值会压缩其他区间，精确读数以右列为准。整理多一次点击，换来浏览时整行可编辑，避免误触停止追踪。窄屏整理操作单独占一行。

1. 用 [render.js](goals/render.js) 替换 review.js 中的 renderReviewGoals，并带上 atlasBounds。追加 [goals.css](goals/goals.css)，限定于 #reviewGoals。保留 App 原有 el、esc、ICONS、reviewGoalIds 等依赖。不要将 demo.js 或 theme.js 加入 App。
2. [data-goal] 内 [data-edit] 仍进入 muscle，携带 id 和 week，原详情页 #reviewGoalForm、#reviewGoalError 继续生效。独立校样以对话框模拟详情编辑，复盘返回页只做入口。#reviewBack 在正式版调用 back。
3. 自动化点 #organize 展开后再点 [data-move="-1"]、[data-move="1"]、[data-remove]。保留 .goal-management-row、#reviewAddGoal、muscle/name/lower/upper、output 和 #resetGoalList。预置选择隐藏名称，自定义最多 24 字符。恢复前确认，保留自定义名称及历史归属。示例在内存中运行，正式版沿用 saveState。
4. #jumpAdd 滚动至添加表单。超过 99 组缩小数字并减少刻度标签，长名称换行。[压力样例](goals/long.png) 使用 24 字与 888–999 组。

## 05　动效备选

[enter.css](anim/enter.css) 只处理一级 tab 进入，正文从下方 5px、55% 不透明度过渡至原位，165ms，底栏固定。仅在允许动效时启用，保留现有减少动态效果规则。未做真机帧率测试。

## 验证范围

Edge 无头渲染，390×844、320×680，底栏对照为同宽 170px 局部。54 张 PNG。[checks.json](checks.json) 每项记录场景与可见控件最小边长（CSS px），共 93 次布局检查，检测横向溢出及小于 44px 的控件。覆盖六套主题浅深、两宽度的底栏与目标列表/整理，另测双主题继续、编辑、长名称和原 App 样式叠加。首页、已保存、app 前缀图用原页面函数在独立浏览器内存中叠加样式与示例数据。

独立原型实测排序、停止追踪、预置加回、上下限倒置拦截、自定义添加、编辑保存、取消及确认恢复、恢复后自定义名称保留。未修改 App 源码或 assets/v5.2，未打包 APK，未跑完整 App 回归。移植后需核对真机 WebView 字体缩放、输入法遮挡和桌面掩模。

