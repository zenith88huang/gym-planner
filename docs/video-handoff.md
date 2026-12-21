# GymPlanner 演示视频 · 交接书（给新对话的 Agent）

> 读这一份就能直接开工。目标：**全自动**产出一条 1920×1080 横屏演示视频，展示这款自用健身记录 App 的用法与质感，发给同学看。
> **不需要、也不应该向用户提问，更不要让用户动手**——环境、素材、剪辑、成片全部由你完成。

---

## 0. 交付物与硬约束

| 项 | 要求 |
|---|---|
| 成片 | `C:\Users\CJY\WorkBuddy\2026-10-20-23-48-23\gym-app\docs\video\GymPlanner-demo.mp4` |
| 规格 | 1920×1080（16:9 横屏）、30fps、H.264 + yuv420p + faststart、AAC 192k；时长 **75–85 秒**；文件尽量 ≤ 50MB |
| 封面 | 同目录 `cover.png`（从成片抽一帧最好看的，或片头字卡） |
| 中间文件 | 全部放 `gym-app/docs/video/`（脚本、stage.html、截图 shots/、帧序列 frames/、音频）；**帧序列渲完可删，保留脚本 + 成片 + README** |
| 禁止 | **不要修改 App 源码**（`*.js` / `styles.css` / `index.html` / `build-apk.sh` / `android/` 一律不动）；演示数据只通过浏览器注入 |
| 声音 | **无配音**。只允许 BGM（免版权，推荐脚本合成）+ 可选极轻音效 |
| 画面 | 必须使用**真实 App 界面截图**（浏览器打开 `index.html` 截出来）；禁止 AI 生成界面、禁止手绘假 UI |
| 自由度 | 分镜时间/文案可微调，但 §5 列出的功能点别删；中途自己排错，按 §8 降级，**保证最终一定有 mp4** |

---

## 1. 产品是什么（文案的底线）

GymPlanner 是用户自己写的 Android 健身记录 App（WebView 壳 + 原生 JS，深色玻璃拟态，纯本地、无账号、无网络）。
**核心宗旨：只记事实，不做判断**——它不推荐练什么、不替你加重、不给训练建议，只把"今天做了什么"记得又快又好看。

可以直接写进字幕的事实：

- **首页是「记录」页**：一卡一天（同一天多次训练合并成一张卡），动作名独占一行、右侧是本次总容量，下面是小表（行＝重量 / 次数 / RIR，列＝每组）
- **开始训练**：选日期（默认今天、可回选日期补录）→ 选训练日 **推**（胸肩肱三腹）/ **拉**（背肱二腹）/ **腿**（腿腹）或自定义部位（默认勾 肩·肱二·肱三·腹）
- **训练清单＝候选池**：单击只震动，**双击**（380ms 内两下）才激活成记录卡，并按双击顺序排在已激活区；计时从第一次双击开始
- **记一组**：点行展开 → 次数有 **5–15 预设**，点一下即写入、**次数 > 0 自动打 ✓**（不用点「完成」）；重量数字可改（自重动作留 0 也算）；RIR 可选 0–5；`+ 加一组` / `删除该组`；长按卡片可拖动排序；左滑卡片「退回」候选池
- **结束**：汇总页「已保存」，有 PR 徽章（同一动作首条记录只做基线，超过历史最大重量或最佳单组容量才亮 PR）
- **动作详情**（训练中点动作名 / 计划页点卡片）：重量单位 kg / lbs / **片**（全局生效）、历史最大容量、容量趋势折线（横轴 上次/本次，每个点上方标当次重量）、按天归并的历史记录
- **多选复制**：记录页右上角方框可跨日期多选 → 复制出一段对齐的文本（动作 / 组数 / 重量 / 次数 / RIR，日期行带时长）
- **日历**（记录页左上角）：年 / 月 / 周 / 日 四个视图，训练日打蓝点，点某天看当天记录
- **统计**（计划页左上角）：累计天数/次数/组数/容量、部位分布、近 8 周训练次数柱状、近 6 月训练天数、常练动作、纪录（单日最高容量 / 最长连续 / 当前连续）——全是事实汇总
- **单位「片」**：不知道器械每片多重时只记片数，容量记「片次」不折算 kg
- **自动备份**：每次结束训练静默写一份到 `Download/GymPlanner备份/`，保留最近 7 份
- 别的：单手可用、深色模式、长按拖动、左滑删除（以「天」为单位）

**绝对不要写 / 暗示的东西**（App 没有）：账号登录、云同步、社交排行、AI 计划、自动加重、训练建议、组间休息倒计时、教练课程、导出 txt、iOS 版、心率/手表联动。
**别用「智能」「AI 推荐」「帮你安排」这类词**——卖点恰恰相反：**它不替你判断**。

---

## 2. 素材路径（全部绝对路径）

| 素材 | 路径 |
|---|---|
| App 根目录 | `C:\Users\CJY\WorkBuddy\2026-10-20-23-48-23\gym-app` |
| 入口页 | `gym-app\index.html`（纯静态、无构建，直接用浏览器打开或本地起 http 服务） |
| 源码 | `data.js` `store.js` `ui.js` `interactions.js` `screens.js` `main.js` `styles.css` |
| 设计文档（功能口径） | `gym-app\docs\design-v4-weight-free-log.md`（4.1–4.9 节） |
| 交接文档（工程背景） | `C:\Users\CJY\WorkBuddy\2026-10-20-23-48-23\HANDOFF.md` |
| 演示数据生成器 | `gym-app\docs\make-demo-state.js` → 运行 `node docs/make-demo-state.js` → 输出 `gym-app\docs\video-demo-state.json` |
| 安装包（只用于片尾文字，不放进画面） | `gym-app\dist\GymPlanner-v4.7-alpha.apk` |
| 可用字体（本机已装） | `C:\Windows\Fonts\NotoSansSC-VF.ttf`（Noto Sans SC）、`msyh.ttc`（微软雅黑）——stage 用 `font-family: "Noto Sans SC","Microsoft YaHei",sans-serif` 即可，无需联网 |

**演示数据**：`node docs/make-demo-state.js` 以**运行当天**为"今天"往前推，生成 9 天 9 次训练（今天一条：胸 + 肱三 + 腹，5 个动作 15 组 57 分钟；前 2 天拉日；更早推/拉/腿交替）、17 个动作（含片单位：器械夹胸、哑铃侧平举、坐姿腿屈伸；自重：引体向上、悬垂举腿、卷腹）。共 135 组、约 34.2 t、18 组按片、53 个 PR 标记。
**录之前务必跑一次生成器**（日期要对得上"今天"）；不要改成真实个人数据。

---

## 3. 视觉规格（横屏 16:9，大气、有质感、不浮夸）

- **画布** 1920×1080，**帧率 30fps**，H.264（High）、yuv420p、CRF 17–19、`-movflags +faststart`，音频 AAC 192k。总长 75–85s，别超 90s。
- **底色**：暗色渐变 `#070b12 → #0d1420`，右上 + 左下两团柔光（`rgba(94,178,255,.13)` 径向渐变），可加极淡的 1px 网格或斜线纹理。和 App 的深色玻璃拟态同一色系。
- **主色** `#5eb2ff`（App 的 accent），主文字 `#e8eef7`，次文字 `#8a97ad`，卡片 `rgba(255,255,255,.05)` + `1px rgba(255,255,255,.09)` 边框。
- **构图**：左侧 40–45% 放标题 + 要点 + 字幕；右侧（或居中偏右）一台**手机框里的真实界面**。
  - 截图以 `viewport 390×844, deviceScaleFactor 2` 得到 **780×1688 PNG**，在 stage 里缩放到高约 860–900px（宽约 400–415px）。
  - 手机框用 CSS 画：外层圆角 56px、`border: 1.5px solid rgba(255,255,255,.14)`、一层柔和外发光（`box-shadow: 0 30px 80px rgba(0,0,0,.55), 0 0 60px rgba(94,178,255,.18)`）、内层屏幕圆角 44px。**不要刘海/挖孔**，干净为上。
- **文字层级**：大标题 56–64px / 700；要点 30–34px / 500，行距 1.5；字幕 30px / 500；英文小标 18px 大写 + 字距 4px。所有文字距画布边 ≥ 96px。字幕条在底部：高约 96px、圆角 20px、背景 `rgba(5,9,15,.72)`、上边 1px 细线，距底 56px。
- **动效（克制）**：
  - 元素入场：淡入 + 上移 14–20px，350–500ms，cubic ease-out；要点逐条错峰 120ms。
  - 镜头：`.phone` 与 `.shot` 用 `transform: translate() scale()` 做缓慢推近（1 → 1.15~1.22），`transform-origin` 对准要强调的 UI 位置；退场反向。
  - 点击：36px 圆环从 0.6 放大到 1.6 并淡出（0.45s）+ 一个小光标圆点（14px 亮色 + 24px 光晕）在元素间缓动移动。
  - 高亮某个 UI 部位：在截图上叠一层绝对定位的 callout（圆角矩形描边 `#5eb2ff` + 轻微暗化其余区域可选 + 小标签），坐标按截图像素 ÷ 1.92 换算成 CSS px。
  - 场景切换：0.3–0.4s 同色背景淡切，或场景内元素先退后进；**不要**花哨 3D、旋转、闪烁、粒子雨。

---

## 4. 制作路线（**采用 A**）

| 路线 | 做法 | 结论 |
|---|---|---|
| **A 真实截图 + 程序化 stage 动画 + 逐帧渲染** | Playwright 驱动真实 `index.html` 截 PNG → `stage.html`（1920×1080）用纯函数 `__seek(ms)` 控制所有动画 → 逐帧截图 → ffmpeg 合成 + 合成 BGM | **采用**：画面 100% 真界面；逐帧确定，不受渲染卡顿影响；文字可精确排版 |
| B stage 里 iframe 实时跑 App | 转场/计时器/时间依赖不可控，截图难对齐 | 不推荐 |
| C AI 文生视频（VideoGen 等） | 只可做 2–3 秒片头氛围底纹（可选），**绝不用于 UI 或中文文字**（会糊、会乱码） | 可有可无 |

---

## 5. 分镜脚本（约 80 秒；功能点别删，秒数可 ±2s）

> 所有字都是**候选文案**，可润色，但不要改事实。

| 时间 | 画面（手机框里） | 屏幕文字（标题 / 字幕） | 动效要点 |
|---|---|---|---|
| **S0 开场** 0:00–0:04 | 记录页（顶部那张卡完整可见），手机从下方浮入并轻微放大；背景光晕呼吸一次 | 大标题 **GymPlanner**；小标「只记事实的健身记录」；字幕「自己写的健身记录 App · 纯本地 · 无账号 · 无网络」 | 字逐个淡入；一道细光横掠标题 |
| **S1 一卡一天** 0:04–0:16 | 记录页慢慢下移；整张首卡描边高亮 → 推近表格（重量/次数/RIR 行） | 标题「一天的训练，一张卡」；要点逐条：「动作名独占一行」「右侧是本次总容量」「重量 · 次数 · RIR 按组排开」「同一天练两次，自动并成一张」；字幕「12月18日 · 胸 + 肱三 + 腹 · 5 个动作 · 15 组 · 57 分钟」（日期跟着生成器当天） | 推近表格时 origin 对准 `.la-tbl`；要点错峰入场 |
| **S2 开始训练** 0:16–0:22 | 开始训练页：光标点「推」→ 三个 `.part-chip` 高亮；再轻点「生成训练清单」 | 标题「选训练日：推 / 拉 / 腿」；字幕「也可以自定义部位，或挑一个过去的日期补录」 | 点击处水波圆环；按钮按下缩放 |
| **S3 双击才加入** 0:22–0:30 | 训练页候选池：光标在「杠铃卧推」**单击一下**（水波纹 + 轻微抖动，行不动）→ **再双击** → 行变成记录卡、计时 00:00→00:01 起步；接着双击第二个动作 | 标题「单击只是试按，双击才加入」；字幕「加入的先后，就是训练的顺序」 | 双击时两下圆环；卡片出现时整卡高亮 0.4s |
| **S4 点一下就记好** 0:30–0:40 | 点开第 1 组 → 点「12」预设 → 行变 ✓、顶部「已记 1 组 · 540 kg」；重量填 45；再快速点下一组「11」→ ✓ | 标题「点一下次数，就记好了」；要点「5–15 预设，一点即写入」「次数 > 0 自动打勾，不用点完成」「RIR 可选，不记也行」；字幕「自重动作重量留 0 也能记」 | 汇总数字变化时闪一下 accent 色；光标移动要慢于真实速度（观众跟得上） |
| **S5 组数与顺序** 0:40–0:45 | `+ 加一组` 点一下（卡片多一行）；一个拖拽示意（可以让光标按在卡片上做轻微位移，或用 callout 标注）；左滑示意「退回」→ 可只做加一组 + callout 说明 | 字幕「组数现场加，顺序长按拖动，不想练的动作左滑退回」 | 加组后新行高亮 |
| **S6 结束即保存** 0:45–0:52 | 点右上 ✓ → 汇总页「已保存」（完成组数 / 总容量 / PR）→ 回到记录页，今天的新卡片在最上方整卡高亮 | 标题「结束即保存」；字幕「今天这张卡，已经并进原来那一天的记录里」 | 汇总三个数字滚动登场；新卡描边脉冲一下 |
| **S7 每个动作都有迹可查** 0:52–1:02 | 动作详情页：单位 `kg / lbs / 片` 三格 → 历史最大容量卡 → 趋势折线（每个点标着 40kg / 42.5kg / 45kg）→ 历史记录（一天一块）；快速切回计划页卡片（历史最大） | 标题「每个动作的历史」；要点「历史最大容量：哪天、什么组数」「趋势折线，每个点标出当次重量」「kg / lbs / 片 全局切换」 | 折线用「绘制」感（淡入或 clip 从左到右，若实现麻烦就整块淡入）；推近趋势图 |
| **S8 多选复制** 1:02–1:10 | 记录页：勾选两天卡片右上角方框 → 底部浮出「已选 2 天 · 复制」→ 点「复制」→ 画面右侧/居中浮出等宽字体的「已复制」文本卡 | 标题「选两天，复制成一段文字」；字幕「动作 · 组数 · 重量 · 次数 · RIR，列是对齐的」 | 文本卡用等宽字体（如 `Consolas,"Cascadia Mono",monospace`），逐行显现 |
| **S9 日历 & 统计** 1:10–1:21 | 记录页左上角日历 → 月视图（蓝点）→ 周视图 → 年视图（12 个小格亮）→ 点某天看当天记录 → 返回；切计划页 → 统计页：累计四数字、部位分布条形生长、近 8 周柱状逐根升起、纪录 | 标题「练了哪天，一目了然」→「统计：只汇总事实」；字幕「没有『应该练什么』，只有你练过的」 | 条形 `scaleX 0→1`；柱子 `scaleY 0→1` 错峰；四数字用滚动数字效果 |
| **S10 收尾** 1:21–1:27 | 记录页定格（或暗化）+ 大字 | 三行大字：**只记事实** / **不做建议** / **数据在你手里**；小字「自动备份到手机存储 · 保留 7 份」；末尾 **GymPlanner** + 「想试的找我要安装包」 | 三行错峰淡入；BGM 收束淡出，最后 2 秒留黑 |

**复制的文本卡内容**：不要手写！在页面里勾选那两天后，执行 `buildLogsText(selectedLogs())` 取真实返回值（行数太多就只展示前 4–5 个动作 + 省略号）。格式示例：
```
动作          组数  重量       次数                RIR
2026-12-18 · 胸 + 肱三 + 腹 · 57min
杠铃卧推      3     45 kg      12 / 11 / 9         2 / 1 / -
上斜哑铃卧推  3     26 kg      11 / 10 / 9
```

---

## 6. 技术执行（照做即可）

### 6.1 配环境（自己搞定，别问用户）

- 本机：Windows + Git Bash（Bash 工具是 POSIX shell，用正斜杠路径）；`node` v22 在 PATH；python 3.13 可用；**系统 PATH 里没有 ffmpeg，node_modules 里没有 playwright** —— 都要自己装。
- 建工作目录：`gym-app/docs/video/`，在里面 `npm init -y`，然后：
  - `npm i playwright ffmpeg-static`（若下载慢/失败：`npm i playwright-core` + 用系统已装的 Edge：`chromium.launch({ channel: "msedge", headless: true })`，通常无需下载浏览器；否则 `npx playwright install chromium`）
  - ffmpeg：`require("ffmpeg-static")` 给出可执行文件路径；装不上就 `python -m pip install imageio-ffmpeg`，用 `python -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"`。
  - python 侧：`pip install numpy`（合成 BGM 用；没有也能用标准库写）。
- 若 npm 完全不通：走 Python：`pip install playwright imageio-ffmpeg numpy pillow` → `python -m playwright install chromium`；逻辑一样。

### 6.2 起本地服务 + 注入演示数据

1. 先 `node gym-app/docs/make-demo-state.js`（**在录制当天跑**，生成 `docs/video-demo-state.json`）。
2. 起静态服务：`python -m http.server 8765 --directory "C:/Users/CJY/WorkBuddy/2026-10-20-23-48-23/gym-app"`（后台运行）。
3. Playwright 打开 `http://127.0.0.1:8765/index.html`。
   - 无 `AndroidBridge` 时 App 自动走 `localStorage("gymPlanner.v1")`（store.js 的 `rawRead/rawWrite`）。
   - 注入两种方式任选：
     - `context.addInitScript(s => { try { localStorage.setItem("gymPlanner.v1", JSON.stringify(s)); } catch(e){} }, demo)` 然后 `page.goto`；
     - 或者先 `goto`，再 `page.evaluate(json => { state = normalizeState(json); recalcPRs(); saveState(); }, demo)`，然后 `page.reload()`。
   - 注入后验证：`records` 首页应有 9 张 `.log-card`，第一张是今天的「胸 + 肱三 + 腹」；日历本月 6 个 `.cal-day.has`；统计 9 天 / 135 组 / 34.2 t（若日期跨月，日历数字跟着变，正常）。
   - 页面全局函数/变量可直接 `page.evaluate` 调用：`state`、`navigate(name, params)`、`currentScreen()`、`recalcPRs()`、`buildLogsText(logs)`、`selectedLogs()`。

### 6.3 截真实界面（Playwright，`viewport: {width:390,height:844}, deviceScaleFactor:2`，截图 `780×1688` PNG）

- 每次点击/导航后 `await page.waitForTimeout(450~550)`（`.screen` 进场动画 320ms）；不要触发 hover（无 hover 态）。
- 截全套至少 16 张到 `docs/video/shots/`（文件名如 `01-records.png`）：
  1. `records`：首页默认（含今天这张卡）
  2. `records-2days`：勾选今天与前天两张卡（点击 `.lc-check[data-id="<日期>"]` 两次）→ 底部 `#copyBar` 出现
  3. `picker`：点 `#startBtn` → 点 `.day-btn` 第一个（推）→ 选中的推日页面
  4. `session-pool`：点 `#pickGo` 进入训练页（候选池、未激活）
  5. `session-active`：双击候选「杠铃卧推」（**在同一元素上连点两次 `click()`，间隔 < 380ms**；用 `locator.click(); locator.click()` 即可）→ 变成记录卡；再双击「上斜哑铃卧推」→ 两张卡
  6. `session-edit`：点第一张卡第 1 行 `.set-row[data-e][data-s]` → 展开编辑区；再点 `.rep-chip[data-rep="12"]` → 行变 ✓，顶部 `#sSum` 显示「已记 1 组 · 540 kg」；如要「填了重量」的效果，改 `#stWt` 的值并 `dispatchEvent(new Event("change",{bubbles:true}))`
  7. `session-more`（可选）：点 `.sc-add`（加一组）后
  8. `summary`：点 `#sFinish` → 汇总页（`#sumDone` 之前截）
  9. `exdetail`：在计划页点 `.ex-card`（含 `杠铃卧推`）或训练页点 `.sc-name.link` → 详情页（趋势折线 `.vol-chart` + `.hist-day`）
  10. `calendar-month`：记录页点 `#rCal`；`calendar-week`：点 `.cal-tabs .ct[data-v="week"]`；`calendar-year`：`[data-v="year"]`；`calendar-day`：`[data-v="day"]`（或点月视图里的 `.cal-day[data-date=...]` 进 `day` 页截 `.day-view`）
  11. `plan`：底部 `.tab-item[data-tab="plan"]` → 计划页（胸）
  12. `stats`：计划页点 `#statBtn` → 统计页
- 所有截图前 `await page.evaluate(() => window.scrollTo(0,0))` 不需要（`.card-list` 内部滚动）；要截长列表底部就用 `locator.scrollIntoViewIfNeeded()`。
- **不要伪造 DOM/CSS 内容**；需要哪一屏就真实点过去。

选择器速查（均来自当前源码）：

| 界面 | 用到的选择器 |
|---|---|
| 底部标签 | `.tab-item[data-tab="records"]`、`.tab-item[data-tab="plan"]` |
| 记录页 | `#recList`、`.log-wrap[data-id="YYYY-MM-DD"]`、`.log-card`、`.lc-check[data-id]`、`#startBtn`、`#rCal`（日历）、`#rGear`（备份）、`#copyBar` `#copyCount` `#copyDo`、`.la-block` `.la-tbl`、`.pr-badge` |
| 开始训练 | `#pickDate`、`.day-btn`（0 推 / 1 拉 / 2 腿）、`.part-chip[data-p="胸"]`、`#pickGo` |
| 训练页 | `#sExit`、`#sFinish`、`#sClock`、`#sClockLb`、`#sProgText`、`#sSum`、`.pool-row[data-id]`（候选行，**双击**）、`.pool-name`、`.sess-wrap[data-id]`、`.sc-name.link`（进详情）、`.sc-meta`、`.set-row[data-e][data-s]`、`.set-edit`、`.rep-chip[data-rep]`、`.rir-chip[data-r]`、`#stWt`、`#stClear`、`#stDel`、`.sc-add` |
| 汇总页 | `.sum-title`、`#sumDone`、`.stat-row .stat-card` |
| 动作详情 | `#unitSeg div[data-u]`、`.vol-chart`（SVG，`text` 里有重量标注）、`.hist-card` `.hist-day`、`.sd-value`、`#edBack` |
| 日历 | `#calTabs .ct[data-v="month\|week\|year\|day"]`、`#calPrev` `#calNext` `#calToday`、`#calTitle` `#calSub`、`#calBody`、`.cal-day[data-date]`（有训练带 `.has`）、`.cw-row`、`.yr-cell[data-m]`、`.yr-mini i.on` |
| 日期详情 | `#dayBack`、`.day-view` |
| 计划页 | `#statBtn`（统计）、`#mainAdd`、`#gearBtn`、`.part-tab`、`.ex-card`、`.ex-name`、`.ex-stat` |
| 统计页 | `#stBack`、`.st-grid .st-cell`、`.st-part`、`.st-week-chart`（`rect` 柱子）、`.st-mo-row`、`.st-top-row`、`.st-rec-row` |

> 双击细节：App 用「两次 click 间隔 < 380ms 且同一 `.pool-row`」判定双击（`POOL_DBL_MS = 380`）。Playwright 的 `locator.click()` 之间是 ~50–100ms，连点两次即可；不放心就 `await page.waitForTimeout(120)` 再点第二下，别超过 300ms。单击会加 180ms 的 `.tap` 高亮，不影响下一击。

### 6.4 搭 Stage（`docs/video/stage.html` + `stage.css` + `stage.js`）

- 1920×1080 固定，`body { margin:0; overflow:hidden }`；`<img class="shot">` 引用 `shots/*.png`（用 `file://` 打开或另起 http 都行，Playwright 用 `page.goto("file:///.../stage.html")` 可以加载同目录图片）。
- 结构：背景层（渐变 + 光晕 + 纹理）→ 每个场景 `<section class="scene" data-s="0">…</section>`（绝对定位，铺满画布）→ 手机框 `.phone`（内含 `.shot`）→ 左侧 `.copy`（标题 `.t`、要点 `.p`、英文小标 `.kicker`）→ 全局字幕 `.subtitle` → 光标 `.cursor` + `.ripple`。
- **动画全部写成时间的纯函数**：
  ```js
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const ease=p=>1-Math.pow(1-p,3);
  window.__seek=function(ms){ /* 根据 ms 算出每个场景的进出、每条文字的入场、手机的 scale/translate、光标位置、字幕显隐，直接设 style */ };
  ```
  规则：**禁用 CSS transition / animation、禁用 requestAnimationFrame/setTimeout 驱动动画**（会让逐帧截图不确定）。切场景 = 按时间窗算 opacity。任何元素在 `__seek` 里都由 `ms` 唯一决定状态（幂等）。
- 坐标换算：截图是 780×1688，显示成宽 W×高 H 时，截图像素 `(px,py)` → 屏幕 `(px*W/780, py*H/1688)`。callout 圆环/框就叠在 `.shot` 外层容器上（同一坐标系）。
- 先写一个静态的「调试页」或直接 `__seek(某时刻)` 截 3–4 张 1920×1080 样张自查排版，再开渲。

### 6.5 逐帧渲染 + ffmpeg

```js
const FPS=30, TOTAL=80;                                  // 秒，按实际总长改
for(let f=0; f<TOTAL*FPS; f++){
  await page.evaluate(ms => window.__seek(ms), f*1000/FPS);
  await page.screenshot({ path:`frames/${String(f).padStart(5,"0")}.jpg`, type:"jpeg", quality:93 });
}
```
- 每帧约 60–150ms，2400 帧约 4–8 分钟；先跑 60 帧测速。支持「先渲 2 秒小样」看效果再全渲。
- 合成（`FF=ffmpeg 可执行路径`）：
  ```
  "$FF" -y -framerate 30 -i frames/%05d.jpg -i bgm.wav \
    -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p \
    -movflags +faststart -c:a aac -b:a 192k -shortest -t 80 out.mp4
  ```
  没有音轨就先去 `-i bgm.wav -c:a ... -shortest` 这一组参数出无声版，最后再 `-c:v copy` 封音轨（很快）。
- **BGM 合成**（无配音，免版权）：写 `docs/video/make_bgm.py`，用 `numpy` + 标准库 `wave` 输出 44.1k/16bit/立体声 WAV，长度=成片长：90–96 BPM、4/4；慢 attack 的 pad（Am9 → Fmaj7 → Cmaj7 → G6 循环，每和弦 ~2.2s，三角波/正弦叠加 + 轻微 chorusing），每拍一个很轻的低频 kick（60–80Hz、50ms 包络，3–5 拍可加一次），8 分音符的极轻 hi-hat 噪声；场景切换点（用 §5 时间轴）加 0.2s 的高通噪声 whoosh；开头 1.5s 淡入、结尾 3s 淡出。目标听感：安静、有节奏推进、不抢戏；峰值 ≤ −3 dBFS。没有 numpy 就用纯标准库写（慢一点但 80s 没问题）。
- 可选音效：点击处 20ms 极轻 click（合成正弦滴答）。宁缺毋滥。

### 6.6 验收（必须做，用看图工具看实际帧）

1. `"$FF" -i out.mp4` 看 duration / 1920x1080 / h264 / aac。
2. 从**成片**抽 8–10 帧（用 `ffmpeg -ss 6 -i out.mp4 -frames:v 1 check/06.png`）逐张看：有没有空白帧、文字被裁、手机框里截图错位、中文字体缺失（豆腐块）、字幕错别字、数字与演示数据不符。
3. 核对数据：今天那天=胸 + 肱三 + 腹、5 个动作 15 组 57 分钟（若录制日不同，以 `video-demo-state.json` 为准重新看）；`已记 1 组 · 540 kg` 对应 45kg×12；统计 9 天 135 组 34.2 t（若跨月则以实际为准）。
4. 写 `docs/video/README.md`：成片路径、封面路径、分镜时间轴（实际用的字幕文案）、BGM 是否生成成功、重跑命令（生成数据 → 截图 → 渲染 → 合成）。
5. `cover.png`：从成片抽 1.0–2.0s 或结尾定格的帧。
6. 最后回复里给出成片和 cover 的路径，并调用 `present_files` 给用户（mp4 在前）。

---

## 7. 文案与准确性守则

- 全部简体中文；术语用 App 里的原词：**记录 / 开始训练 / 可选动作 / 双击加入 / 加一组 / 退回 / 历史最大容量 / 容量趋势 / 历史记录 / 训练统计**。
- 可以强调「**双击**才加入」「点一下就记好」「不做建议」。
- 不要把 Playwright 驱动时的**测试数据措辞**写进字幕（比如「已记 1 组 · 540 kg」是过程态，字幕里别出现它，让它只出现在画面里）。
- 出现日期时用纯数字「12月18日」式，不要写「今天」除非是字幕口吻（可接受）。
- 不出现真实人名、学校、联系方式、真实账号；截图里没有系统状态栏/浏览器地址栏。
- 分镜里「左滑」「长按拖动」若在自动截图里不好做，**不要伪造** —— 用 callout 文字标注说明即可，或跳过该动效，只保留「加一组」。

---

## 8. 降级方案（按顺序试，兜底保证有 mp4）

1. **npm 装不上 playwright** → 试 `npm i playwright-core` + 系统 Edge（`channel:"msedge"`）；或走 Python `pip install playwright imageio-ffmpeg`；`playwright install chromium` 若网络失败可设 `PLAYWRIGHT_DOWNLOAD_HOST` 或改用 `channel:"chrome"`。
2. **ffmpeg 装不上** → `npm i ffmpeg-static` / `pip install imageio-ffmpeg` / 下载静态 ffmpeg 放 `docs/video/tools/`（哪个通用哪个）。
3. **逐帧渲染太慢** → 降到 24fps；或把渲染区域缩到 1600×900（不推荐，只在实在来不及）；不要降画质到看不清字。
4. **实时录屏兜底**（只在第 1–3 条都失败时）：Playwright `recordVideo: { dir, size:{width:1920,height:1080} }` 打开一个「按真实时间自动播放」的 stage 页面录 80s（把 `__seek` 用 `performance.now()` 实时驱动，不做逐帧截图）；能拿到 webm，若 ffmpeg 可用再转 mp4。
5. **BGM 弄不出来** → 先交无声 mp4（并在 README 说明），别为了音频卡住成片。
6. **截不到某个画面** → 用相邻的真实截图 + callout 文字替代，不要画假界面。

---

## 9. 完成定义（交差前逐条自查）

- [ ] `gym-app/docs/video/GymPlanner-demo.mp4` 存在：1920×1080、≥75s、H.264/yuv420p、可播放（已抽帧检查）
- [ ] `cover.png` 已从成片抽帧；`docs/video/README.md` 已写（时间轴/字幕/重跑命令）
- [ ] 画面全是真实 App 截图（手机框内无裁切、无错位、中文字体正常）
- [ ] 覆盖这些功能点：记录卡一卡一天 / 开始训练·选推拉腿 / **双击激活** / 点次数自动 ✓ / 加一组 / 结束保存 / 动作详情（趋势+历史+单位）/ 多选复制（真实文本）/ 日历（月·周·年）/ 统计
- [ ] 字幕无错别字；无「AI / 智能 / 自动加重 / 建议」等不实描述；与 §1 事实一致
- [ ] 有音轨（自查音量不爆）或 README 说明无声原因
- [ ] App 源码未被改动；临时帧序列（frames/）如占空间大则渲完删除，保留脚本与截图
- [ ] 最后用 `present_files` 把 mp4 和 cover 交给用户，并一句话说明做了什么

---

## 附：常用命令速查

```bash
# 生成/刷新演示数据（录制当天跑，日期会对）
node "C:/Users/CJY/WorkBuddy/2026-10-20-23-48-23/gym-app/docs/make-demo-state.js"

# 起静态服务（后台）
python -m http.server 8765 --directory "C:/Users/CJY/WorkBuddy/2026-10-20-23-48-23/gym-app"
```
