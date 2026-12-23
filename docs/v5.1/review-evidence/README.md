# v5.1 复核证据截图

本目录是 2026-12-24 只读复核时实际运行产生的截图节选（不是设计稿或重绘）。

## 运行环境与数据

- 入口：`http://127.0.0.1:8765/index.html`（当前工作树，v5.1.0 / versionCode 19 / commit feb3f85）
- 浏览器：Microsoft Edge headless via Playwright；主视口 390×844，deviceScaleFactor=2；另抽查 320×700。
- 主题：默认孔雀绿浅色；另有明确的深色截图。
- 主数据：`C:\Users\CJY\Downloads\vivo办公套件\健身计划备份_20261223.json` 的隔离副本（30 个动作、14 场、11 个训练日、235 组；2026-11-25 至 2026-12-23）。它作为 `localStorage["gymPlanner.v1"]` 载入临时浏览器 context，**未写回源备份，也未写回项目数据**。
- 边界数据另用临时合成状态（如 A38 同名反例、双器械、损坏备份）；不要把这些截图当作 Android 真机结果。
- 所有截图都来自真实运行入口；没有用设计参考图替代。`31-v50-home.png`、`32-v50-day.png` 是从 v5.0.0 基线运行得到的对照。
- 补充产物核验（2026-12-24，只读）：`apksigner verify` 显示 v5.0/v5.1 签名证书 SHA-256 同为 `a47e7f15c465e8744865c30222473e61d2a75af3d0086397adff061eff7479ee`；`aapt2 dump badging` 显示 package 同为 `com.cjy.gymplanner`、versionCode 18→19；GitHub Release `v5.1.0` 的 APK 资产 sha256 `5b8b9dbb…66f4253` 与本地 `dist/FormAtlas-v5.1.0.apk` 一致。未在手机执行覆盖安装。

## 截图索引

| 文件 | 对应现象/证据 |
|---|---|
| `01-home-month.png` | 首页月视图；五栏、题字/印、三栏日条目、右上肩背素描（2026-12） |
| `02-home-month-next.png` | 翻到 1 月：肩背素描仍是同一张 `journal-reference.png`（A34） |
| `03-home-week-coverage.png` | 周视图：正/背覆盖仍是平涂简化 SVG（A33/A05/RC-04） |
| `04-home-year.png` | 年视图：12 个描边月卡，浅色空格几乎不可见 |
| `05-home-month-scroll.png` | 12 月月视图列表底部：出现 11 月 25/27/28/29 的日条目；与“本月训练 7 天”不一致（RC-03/RC-09） |
| `06-home-select.png` | 多选态：右侧 32×72 实心绿块中勾选不可见；行尾常驻淡 ✓ 易误读为完成 |
| `07-day-detail.png` | 日详情顶部：没有左局部肌/右器械图；只有器械名称下拉（A42/DT-02/DT-03） |
| `08-day-equipment.png` | 日详情把旧记录器械选为“抓手版侧平举机”后；仍是“器械”文字标签与名称下拉，非点图选择 |
| `09-day-two-sessions.png` | 12-20 同日两场按场分段（已验证通过的部分） |
| `10-exdetail.png` | 共用动作详情；旧式卡片、文字按钮 |
| `11-exdetail-equipment-history.png` | 同机历史显示器械名“抓手版侧平举机 / 暂无这台器械的记录”（A37；且旧记录无 equipmentId 导致历史失联） |
| `12-review-goals.png` | 周目标前 10 行与 10 个默认目标/区间（通过的部分） |
| `13-review-other-muscles.png` | “其他肌群”同时列 三角肌 11 组 / 腹部 6 组，与子项重复（RV-03/RV-02） |
| `14-review-goals-manage.png` | 管理周目标：大量带框按钮的旧式表单；功能本身有增删排序/恢复 |
| `15-review-trends.png` | 动作趋势：按部位、只列有数据（通过），但每行只有名称+›，无趋势曲线 |
| `16-review-stats.png` | 统计：9 张旧式 glass 卡片；部分图表文字低对比 |
| `17-muscle-deltoid-side.png` | 唯一 A33 浮雕：只在肩中束；固定深底、图注对比 2.13:1 |
| `18-muscle-chest.png` | 胸肌详情无任何肌肉图/浮雕（A33 全场景失败） |
| `19-muscle-mapping.png` | 肌群归属仍是简笔人体 SVG；肩中束选中时图上 0 个高亮区域（`on=0`） |
| `20-library.png` | 动作库：动作列表、分类胶囊（仅有部分部位在 390 屏内） |
| `21-settings.png` | 设置：六套主题/模式、备份更新入口（沿用/部分），仍有返回箭头与旧式方框 |
| `22-start-picker.png` | 开始训练：日期+推拉腿+自定义部位 |
| `23-session-added.png` | 训练页：没有底稿动作参考（器械侧平举 3 组全 0）；仍有“器械”+名称下拉与 42×48 小图 |
| `24-session-row-confirm.png` | 点有效底稿行确认（A36 初段通过；继承 RIR） |
| `25-session-expanded.png` | 空组点开编辑区：5–15 快捷次数、自定义、重量、RIR；框数量多，旧式界面 |
| `26-summary.png` | 结束训练后的完成页（圆印、仅已确认组入记录） |
| `27-review-stats-dark.png` | 深色统计：图表轴/数值部分对比度不足 |
| `28-home-dark.png` | 深色首页月视图 |
| `29-320-review-goals.png` | 320 宽管理周目标：仍无横向溢出，但出现折行 |
| `30-320-day.png` | 320 宽日详情：同 A42 问题 |
| `31-v50-home.png` | v5.0.0 首页（旧卡片/“查看当天”/图例/3 栏） |
| `32-v50-day.png` | v5.0.0 日详情（旧卡片+器械下拉，v5.1 这一结构几乎未改） |
| `33-session-addset.png` | 删组后加一组：RIR 变为 null（A36 边界） |
| `34-update-sheet.png` | 更新弹层（非强制）；“正在检查更新…”toast 会短暂盖在说明文字上 |

## 关联的详细审计底稿（项目外，仅本机）

- 数据层：`C:\Users\CJY\WorkBuddy\2026-10-20-23-48-23\gym-v51-audit\finding-data.md`
- 运行态 UI：`...\finding-ui.md`，全部交互截图在 `...\ui-shots\`
- v5.0→v5.1 对照：`...\finding-v50.md`
- 视觉质量：`...\finding-quality.md`

本目录和 `REQUIREMENTS_CHECKLIST.md` 是一次只读复核的产物，不修改源码或数据。
