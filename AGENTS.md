# AGENTS.md · 工程说明（给新的 AI 会话 / 协作者）

读完这一份就能上手：它记录了这个 App 是什么、哪些约定不能破、怎么改、怎么测、怎么发版。
更细的设计来龙去脉见 `docs/design-v4-weight-free-log.md`。v5 的当前用户入口见 `README.md`。

## 1. 这是什么 / 铁律

**修身策 Form Atlas**（原 GymPlanner）：个人自用的 Android 健身记录 App。纯前端（原生 JS + CSS，无运行时依赖）+ 单 Activity WebView 安卓壳，数据全部存本机。保留原应用 ID、签名和存储位置以支持覆盖升级。

不可违反的产品约定：

1. **记录优先**：App 只负责把每次训练记清楚。不做计划板，**不做加重建议 / 任何自动决策**。
2. **重量为自变量、次数浮动**：动作库只存 `{id, part, name, py, order, unit}`，**不存预设重量、不存组数**；每次训练的预填值取该动作上一次的表现。
3. **训练顺序 = 单击加入候选动作的顺序**。长按拖动可纠正顺序，保存后仍保持顺序。
4. **完成判据 = 次数 > 0**（`autoMarkSet`），不是重量（自重动作重量恒 0）。
5. **单位 `kg / lbs / 片` 切换只换标签、不换算数值**，且全局生效（历史记录、草稿、summary、PR 同步重算）；`片` 不折算 kg，容量记「片次」。
6. **按天归并**：记录页一卡一天、复制文本一天一段、动作历史一天一块；同一天多次训练的同名动作组成拼接（顺序用 `openedAt`，别用 `startAt`——补录都锚在 12:00 会撞）。
7. **界面文案简洁、纯事实**：不要加「你应该…」「建议…」；无记录时写「暂无 / 还没有记录」。
8. **保护用户已认可的交互价值**。保留独立候选区、左滑退回、长按纠序、5–15 次数预设和行内编辑。当前版本见 [v5.6 变更与验收](docs/v5.6/README.md)，设计依据见 v5.1 只读基线及 `REQUIREMENTS_CHECKLIST §9` 的合并裁决。
9. 改动必须过测试：`node test.js`（数据层）+ `node test-ui.js`（jsdom 界面）。新功能同时补断言。

## 2. 目录与职责

| 文件 | 职责 |
|---|---|
| `data.js` | **版本常量 `APP_VERSION` / `APP_VERSION_CODE`**、`APP_REPO`、`PARTS`、`DAY_PRESETS`、`CUSTOM_DEFAULT_PARTS`、`PRESETS` 词库、`UNITS` 等 |
| `atlas.js` | v5.2 视觉资产映射：12 月度素描、正/背全身浮雕、10 局部浮雕、叶级 mask 与主题高亮路径；由 `index.html` 在 `screens.js` 前加载 |
| `store.js` | 状态与纯逻辑：`defaultState/normalizeState/loadState/saveState`、草稿与记录、单位、按天归并、统计、PR、自动备份、版本比较 |
| `screens.js` | 记录首页及日历、训练、日期详情、动作详情、统计、更新确认弹层 |
| `settings.js` | 主题、备份恢复、手动更新入口、首页更新提示 |
| `review.js` | 周目标、肌群归属及组数来源 |
| `interactions.js` | 手势：`attachDragSort`（长按拖动）、`attachSwipeDelete`（左滑）、`attachEdgeStack` |
| `ui.js` | 图标 `ICONS`、`haptic`、`toast`、`el`、`esc` |
| `main.js` | 路由 `RENDERERS`、`navigate/back/currentScreen`、安卓桥回调 `__androidBack` / `__importBackupJson` |
| `styles.css` | 深色玻璃拟态样式（全部手写，CSS 变量在文件顶部） |
| `test.js` + `test-body.js` | 数据层测试（node 直接 eval `data.js + store.js + test-body.js`） |
| `test-ui.js` + `test-ui-body.js` | 界面测试（jsdom 加载全部前端脚本，同步断言；同步测试用 stub `window.AndroidBridge`） |
| `android/java/.../MainActivity.java` | WebView 壳 + `AndroidBridge`（`loadData/saveData/saveBackup/autoBackup/lastAutoBackup/copyText/pickBackup/appVersion/latestReleaseJson/downloadAndInstall`） |
| `android/java/.../ApkProvider.java` | 只读 ContentProvider，把 `cache/update/*.apk` 以 `content://com.cjy.gymplanner.apk/<name>` 交给系统安装器 |
| `build-apk.sh` | 无 Gradle 构建：aapt2 → javac → d8 → jar → zipalign → apksigner；**版本号读自 `data.js`** |

## 3. 数据模型（v4）

```js
state = {
  version: 4,
  exercises: [{ id, part, name, py, order, unit }],          // part ∈ 胸 背 肩 肱二 肱三 腿 腹
  draft: null | { id, date, startedAt, openedAt, parts, entries, activeIds },
  logs: [{ id, date, startAt, openedAt, endAt, durationMin, durationCapped, parts, entries, summary }],
  ui: { part, formAtlasSettings?, reviewGoals?, reviewMappings?, haptics? }
}
entry  = { id, exerciseId, name, part, unit, equipmentId?, sets:[{ setNo, weight, reps, rir, done, skipped }] }
summary = { sets, exercises, volumeKg, plateVolume, plateSets, pr }
```

- `draft.entries` 包含候选和已加入的动作。按 `draft.activeIds` 确定录入区及保存顺序。
- `finalizeDraft(draft)`：**按 `activeIds` 顺序**取 entries（旧草稿没有 `activeIds` 才按库顺序），丢掉未完成的组与没激活的动作；部位自检只保留有记录的部位；时长 = `openedAt → endAt`，封顶 `DURATION_CAP_MIN = 300`。
- 关键函数：`createDraft(parts, date)`、`activateDraftEntry/deactivateDraftEntry/reorderActiveEntries`、`addSetToEntry/removeSetFromEntry`、`poolItemsOf(draft)`（候选池按上次训练排序，同次训练按记录里的训练顺序）、`groupLogsByDate/mergeDayEntries/dayStats`、`recalcPRs()`（按 `date` 从旧到新整表重算）、`setExerciseUnit`、`autoBackup()`、`buildLogsText()`。
- 激活/编辑/保存统一走 `saveState()`；训练页每个写入口用 `renderSessionBody` 内的 `saveDraft()` 在上次成功落盘上做回滚；结束训练在 `finishSession()`：`finalizeDraft → state.logs.unshift → sort(logDate desc, openedAt desc) → recalcPRs → saveState → autoBackup → summary`。
- **v5.2 数据口径**：同名即同动作（trim 后）；PR key = 动作名 + equipmentId(空也算) + 单位，同机同单位才比；`lastEntryFor` 按同单位过滤；未标器械独立成组；补选器械/改单位后重算 PR；同日多场按 `openedAt`（不是 `startAt`）。改这些规则必须跑 `test.js` 的 W1 组。
- **v5.3 资产/高亮**：`assets/v5.3/` 是唯一打包的内容图 + masks（`sketches/` 12 张、12 张 RGBA 透明底浮雕、`masks/` 21 张、`asset-manifest.json`、`assets.sha256`）；`assets/v5.2/` 留仓库作历史，构建脚本从 APK 里排除。高亮不能烤进底图：`atlas.js` 的 `V52_*` 常量已指向 v5.3，mask 在 CSS 叠两层（`color` 0.773 保体积 + `normal` 0.2 保低饱和主题可辨；`.atlas-tint*` / `.review-relief-tint*` / `.ex-map-tint*`）。**mask 源文件由 Codex 以 L 灰度交付；接入时已转成白 RGB + alpha（`assets.sha256` 记录转换后文件），CSS 走默认 alpha，不依赖 `mask-mode`**。换主题高亮自动跟随；新增图要同步 `atlas.js`、manifest、sha256。构建/真机若换图，别把旧 v5.2 加回 `assets/`。
- **v5.2 新界面**：日详情左局部肌图 + 右器械纯图位（`equipmentPickHTML/openEquipmentSheet`，不可见器械名）；动作库卡片为肌肉缩略图 + 名称 + 部位/肌群；年视图为 12 行年索引 ledger；周覆盖正/背浮雕+叶级 mask；归属页为主练/协同两区块。
- **v5.3 新界面/交互**：日历标题固定插槽 + 月/周横滑（`bindCalendarSwipe/calStep/calMoveDir`）；记录卡左滑两态（`OPEN_X=-64`，`swipe-revealed`/`--swipe-space`）；底栏中央仅杠铃 50×33 色块；日详情等宽双列且 `has-art` 去框；动作详情 `.ex-mapping-card`（`#editMuscleMapping` 保留跳转）；训练页 `#sDiscard` 确认后清稿（`openConfirmSheet`，写失败回滚）；周目标页 `#reviewGoals`（整理才显示排序/停止追踪，`atlasBounds()`，保留 `#reviewAddGoal` 等旧 hooks）；品牌 `SEAL_MARK` 为短杠铃；launcher 炭墨 `#25272B` + `#FFF3DC`。唯一测试真源是 `test.js` / `test-ui.js`，当前基线见 §7。
- **v5.4 真机修复**：
  - **高亮不能只靠 CSS mask**：部分 Android WebView 不渲染 `mask-image + mix-blend-mode`，周图/局部图会只剩灰阶。`atlas.js` 末尾有 Canvas 合成高亮（`paintHighlightSurfaces/repaintHighlightSurfaces`）：读 stage 里的 tint span 的 mask URL，用 `destination-in` 抠出色层，`color .773 + normal .2` 叠到底图；成功后 stage 加 `.stage-canvas-ready` 隐藏 CSS 叠层。`MutationObserver` 自动处理路由/日历/`<details open>`，`applyAppTheme()` 负责换色重画。**改高亮时 canvas 与 CSS 两套都要保**；不要删 tint spans（它们提供 mask URL 与回退）。
  - 浅色主题下 `attachEdgeStack` 不再 `brightness()` 压黑（改 `opacity 1→.9`），深色主题保留 `brightness(1-.45p)`；`document.documentElement.dataset.atlasMode` 是依据。底栏/记录页断点：`journal-screen` 的 `padding-inline:10px` 与 `.journal-screen > .tabbar` 的 `margin-inline:-10px` 都只在 `max-width:345px` 生效（原来 tabbar 是 360、正文是 345，346–360 宽度底栏会缩进 4px）。
  - 选中日期后不再出现 `#rCal`「回到X月」按钮；再点日历里已选中的同一天即取消筛选（`calView.date = cell.dataset.date; journalDate = journalDate === calView.date ? null : calView.date`）。**`#rCal` 已删除，别再往测试/页面里加回**。
  - **更新进度**：`screens.js` 的 `openUpdateProgress/upgRender/handleAtlasUpdateProgress`（`window.__atlasUpdateProgress`）驱动 `.update-progress-sheet`；原生 `Bridge.downloadAndInstall` 通过 `emitUpdateState` 回传 `preparing/permission/downloading/verifying/installer/cancelled/error`（JSON 字段 phase/bytes/total/speed/message/fileName/versionName）。`cancelUpdateDownload` 用 `updateSession` + `update-<session>.tmp` 作废旧线程，`installDownloadedApk` 重开安装器；`downloadingUpdate/updateConn/updateThread` 等是 MainActivity 级 volatile 字段。返回键：`main.js __androidBack` 在下载中吞掉，在可关闭态点 `#upgClose`。进度弹窗只在**新版本 JS + 新版本原生**之间工作：5.3→5.4 仍走旧 5.3 的旧弹层，5.4 之后的下一次更新才看得到进度。
  - **v5.4.1 Codex 精修弹窗**：`screens.js` 进度函数已替换为 `docs/v5.4/codex-progress-design/screens.progress.js`（横向刻度尺；`#upgPct/#upgBytes/#upgSpeed/.upg-eta`；`st.app.inert` + 焦点循环；`data-phase` 驱动；忽略取消后的迟到 downloading）；`styles.css` 末尾是 `progress.css`（旧 v5.4 样式块已删除）。额外加了 `upgReadableError()`（HTTP 403→“服务器拒绝了下载请求”，保留 HTTP 状态）。别把旧版 `.upg-pct/.upg-rail/.upg-stats` 样式或 `#upgBadge` 文本当标题加回去；现在 `#upgBadge` 是品牌眉栏、`#upgSub` 是状态、`.upg-eta` 是估时。
  - **v5.5 细节更新**：
    - 动作库卡片 `.ex-thumb` 与日详情 `.day-muscle-stage` 都成为 Canvas 高亮 stage：底图 `<img>` + `.atlas-tint` spans（`--atlas-mask`），`__hlMaskUrls` 先读 `.atlas-tint`；`reliefMaskForMuscle` 先查 `V52_LOCAL_MASKS`。新增 8 张派生蒙版（`local/front-chest-upper|mid`、`local/back-back-lats|rhomboids`）在 `assets/v5.3/masks/`，manifest/sha 已更新。**以后再加细分主练，必须在 `atlas.js` 补 local/front/back 三处 mask 映射与 fallback，否则图和目标肌会错位**。
    - `REVIEW_MUSCLES`：胸 → 胸上束/胸中束；背 → 背阔肌/菱形肌/斜方肌/竖脊肌；目标只挂叶级（共 12 条：胸上束 4–6、胸中束 8–10、背阔肌 8–10、菱形肌 4–6，其余同 v5.3）。`REVIEW_PRESET_MAPPING` 支持 `{primary, secondary}` 与旧字符串；**30 个在库动作全部为「主练+协同」预设**（推胸带肩前束+肱三头肌；高位下拉背阔+肱二；开肘划船菱形+肩后束+斜方+肱二；等）。`REVIEW_BROAD_MAPPING` 胸→`chest-mid`、背→`back-lats` 仅作未预设动作回退。用户自定义 `state.ui.reviewMappings` 仍优先且不被预设覆盖；归属页「恢复预设」可回到新预设。
    - 日详情：`.day-action-title` 内是 `.la-name` + `.day-action-sets`（「4 组」紧跟动作名）；`.day-action-meta` 与肌图 `figcaption` 已删；`.day-figures` 为 flex 居中、`align-items:center` 垂直中线对齐；尺寸 390 行宽 240（肌 136×90.7 / 器械 86 或 86×104.4）、360 行宽 214、320 行宽 190，均无溢出。不要退回顶端对齐/整宽铺满。
    - `calView` 默认 `{view:"week", date:null}`；`#sumDone` 回记录页也用周视图并定位保存日期所在周（当年本周则 date=null）；年/月仍可显式切换。
    - 复盘 `#manageReviewGoals` 现在是 `h2.review-goal-heading` 里无文字 `.review-goal-manage`（`ICONS.wrench`，44px）；颜色靠 `.review-body .review-goal-manage { color: var(--accent) }` 压过 `.review-body button { color: inherit }`，删这行图标会变黑。

### v5.6.0 维护要点

- `mergeDayEntries` 只在完成组副本上用 `DAY_SET_SOURCE` 挂载器械和原单位。按日历史和复制共用 `dayEntrySetGroups`，保留 A → B → A 的顺序。原始存档的额外字段不得参与此计算。
- `exerciseVolumeGroups` 按负重、分机片次、自重次数分别生成趋势。PR 继续从原场次重算。器械图、缺图序号和合计说明在 `screens.js` 的动作详情渲染函数里。
- 训练组行使用原生按钮，`attachDragSort` 的训练页配置允许从该按钮开始长按。输入失焦时更新现有单元格，避免替换紧接着要接收点击的节点。底栏短线依赖 `aria-current`。取舍与复核流程见 [UI 研究](docs/v5.6/UI研究与取舍.md)。

## 4. 检查更新（v4.8.0 起）

**前端**（`store.js` + `screens.js`）：

- 手动入口：记录页右上角设置 → `#settingsCheckUpdate` → `checkAppUpdate()`。开启首页提示时用 `requestLatestReleaseJson()` 异步检查，提示可关闭或按版本跳过。
- `currentAppVersion()`：安卓端读 `AndroidBridge.appVersion()`（安装包 `versionName`）；网页预览回退 `APP_VERSION`。
- `compareVersions(remote, current)`：取前三段数字比较（`v4.8.0` / `4.7.1-alpha` 都能解析）。
- `updateInfoFromRelease(rel, current)`：从 `releases/latest` JSON 取 `tag_name`、`body`（说明）、第一个 `*.apk` 资产的 `browser_download_url` / `name` / `size`。
- 安卓端优先走 `AndroidBridge.latestReleaseJson(url)`（原生同步 GET，避开 WebView 跨域）；没有桥（网页预览）走 `fetch`（GitHub API 支持 CORS），此时只能「打开发布页」。
- 有新版本 → `openUpdateSheet(info)`：显示版本号 / 包大小 / 说明，按钮「立即更新」→ `AndroidBridge.downloadAndInstall(apkUrl, apkName, version)`；同版本 → toast「已是最新版本 vX」；失败 → toast「检查更新失败，请检查网络」。

**原生**（`MainActivity.java` + `ApkProvider.java` + Manifest）：

- 权限：`INTERNET`、`REQUEST_INSTALL_PACKAGES`。
- `appVersion()` → `versionName`；`latestReleaseJson(url)` → 同步 GET 返回 body（失败返回空串）。
- `downloadAndInstall(url, fileName, versionName)`：`canRequestPackageInstalls()` 为 false 时先跳系统「安装未知应用」授权页；否则后台线程下载 APK（跟随重定向，校验大小 > 20000 字节）到 `cacheDir/update/<文件名>`，再 `launchInstaller`：`content://com.cjy.gymplanner.apk/<文件名>` + `ACTION_VIEW` + `FLAG_GRANT_READ_URI_PERMISSION` 拉起系统安装器。**系统安装确认弹窗无法跳过**（未 root），这是安卓的限制，交互上就是「点立即更新 → 系统里点一次安装」。
- Manifest 里 `<provider android:name=".ApkProvider" android:authorities="com.cjy.gymplanner.apk" android:exported="false" android:grantUriPermissions="true" />`。
- 发布包必须**同一签名**；新 Release 必须满足：**非 draft、非 prerelease、带 `.apk` 资产**，否则 `releases/latest` 取不到或没有下载地址。

## 5. 命令

```bash
# 测试（需要 jsdom：npm i -D jsdom，或用 NODE_PATH 指向已装 jsdom 的 node_modules）
node test.js
NODE_PATH=<jsdom 所在 node_modules> node test-ui.js

# 构建（需要 JDK 17 + Android SDK build-tools 34.0.0 + platforms/android-34）
bash build-apk.sh        # 产物 dist/FormAtlas-v<APP_VERSION>.apk
```

- 工具链路径：`ANDROID_DEV`（默认 `C:/Users/CJY/AndroidDev`）、`JDK_HOME`、`SDK_HOME`、`GYM_KEYSTORE`。
- Windows PowerShell 可用 `./build-apk.ps1`。覆盖安装必须使用原签名。
- 改完前端：先 `node --check <file>`，再跑两套测试；改完 Java：`bash build-apk.sh` 必须编译通过，并用 `aapt2 dump badging dist/xxx.apk` 核对 versionCode/versionName/权限、用 `zipfile`/`strings` 核对 dex 里有新类与字符串。
- jsdom 没有布局。还需在浏览器验窄屏渲染，在 Android 真机验长按拖动、左滑、软键盘和振动。

## 6. 发版流程（每次都要做全）

1. 改 `data.js` 的 `APP_VERSION`（如 `4.9.0`）与 `APP_VERSION_CODE`（**必须递增**，否则手机拒装）。
2. 跑两套测试，全绿。
3. `bash build-apk.sh` 或 `./build-apk.ps1` → `dist/FormAtlas-v<版本>.apk`。
4. 更新 `README.md` 的版本号 / 功能列表；必要时更新本文件与设计稿。
5. `git add -A && git commit -m "v<版本>: <一句话>"`，推送 `main`。
6. 建 Release 并上传 APK（`<TOKEN>` 需要 `repo` 权限的 GitHub token）：

```bash
VER=4.9.0
# 1) 建 release（非 prerelease）
curl -sS -X POST https://api.github.com/repos/zenith88huang/gym-planner/releases \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
  -d "{\"tag_name\":\"v$VER\",\"name\":\"v$VER · 标题\",\"body\":\"更新说明\",\"prerelease\":false}"
# 2) 上传 APK 资产（用上一步返回的 upload_url 去掉 {?name,label}）
curl -sS -X POST "https://uploads.github.com/repos/zenith88huang/gym-planner/releases/<ID>/assets?name=FormAtlas-v$VER.apk" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/vnd.android.package-archive" \
  --data-binary "@dist/FormAtlas-v$VER.apk"
```

7. 验证：`curl -sS https://api.github.com/repos/zenith88huang/gym-planner/releases/latest` 里 `tag_name` 是新版本且 `assets[].browser_download_url` 可访问。
8. 旧版 App 用户：首页右上角 →「检查更新」→ 立即更新。

> 网络提示：本开发机（WorkBuddy 沙箱）到 `github.com` 的默认 DNS / 代理不稳。`api.github.com`、`uploads.github.com` 直连可用；`github.com` 需要 `curl --resolve github.com:443:<IP>`（可用 IP：140.82.112.3 / 140.82.121.4 / 20.27.177.113）或走仓库旁的 `gh-sync.sh`。这只影响开发机，不影响手机端。

## 7. 测试约定

- `test-body.js`、`test-ui-body.js` 末尾打印 `结果: N 通过, 0 失败` / `UI 测试结果: N 通过, 0 失败`，有失败会 `throw`。当前基线（v5.6.0）为 **数据层 268 项 + 界面 334 项**。
- 界面测试是**同步**执行：测同步路径的功能（如检查更新的原生桥分支）用 `window.AndroidBridge = {...}` stub + 直接 `.click()`；异步路径（`fetch`）在测试末尾只断言请求已发出，完整异步流程用临时探针验证后删除。
- 新增界面测试如果会往 `state.logs` 里塞记录，**测完要清理**再继续后面的断言（后面的用例按记录条数写死了）。
- `window.AndroidBridge = undefined` 可以模拟「网页预览 / 没有原生桥」。

## 8. 已知边界 / 待办

- 同一类 bug 要全查同类路径（如排序类问题要检查训练页、`finalizeDraft`、`mergeDayEntries`、`buildLogsText`、候选池、PR 全链路）。
- 自动更新依赖 GitHub 可达；Release 说明是纯文本展示（`esc` + `pre-line`），不渲染 Markdown。
- `docs/video` 里的大文件（ffmpeg 工具、成片、截图、node_modules）在 `.gitignore` 中，不随仓库走。
- 待办：分页/懒渲染（>300 条记录）、单位批量设置、日历/统计/自动备份/更新流程的真机验收。
