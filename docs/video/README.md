# GymPlanner 演示视频 · README

## 交付物

| 文件 | 说明 |
|---|---|
| `docs/video/GymPlanner-demo.mp4` | **成片**：1920×1080 / 30fps / H.264 High / yuv420p / 83.00 秒 / AAC 192k / faststart / 29.28 MiB |
| `docs/video/cover.png` | 从成片 00:01.8 抽出的 1920×1080 PNG 封面 |
| `docs/video/README.md` | 本说明 |

最终 MP4 的 SHA-256：`6f8c23588bc97ac2e1886d297b2b5c03007d44945b569be7305c64e9b3a93ac4`

完整机检结果见 `qa/final-verify.json`（同内容文本在 `qa/final-verify.txt`）：

- 时长 `00:01:23.00`，2490 帧全部可解码，无 decode error
- 视频 `h264 (High)`、`yuv420p(tv, bt709)`、1920×1080、30 fps、~2.75 Mb/s
- 音频 AAC LC / 44.1 kHz / stereo / ~194 kb/s；综合响度 **−16.0 LUFS**，true peak **−7.1 dBFS**
- 29.28 MiB（≤ 50 MB 目标）；`moov` 在 `mdat` 之前（faststart）
- 与源帧 PSNR：平均 42.54 dB / 最低 41.46 dB（`qa/final-psnr.txt`）

## 视觉方向（实际执行版）

**B 增强版 · 克制高级感，叠入 C 的光场与电影感，保持纪录片的真实、安静。**

- 深色渐变底 `#070b12 → #0d1420` + Acetone 蓝 `#5eb2ff`；左文案、右手机框、底部字幕条；无配音。
- **光场**：多层缓慢呼吸的蓝/冷白/少量暖色极光、斜向柔光束、轨道光弧、细微漂浮尘埃、暗角与极细胶片颗粒；印章式章节大号数字。
- **电影感**：手机轻微 3D 透视漂浮；随重点 UI 逐场推近/拉远（如表格、Rep 预设、趋势图）；细长玻璃高光扫过屏幕；章节切换时极轻的光场呼吸。
- **B 增强动效**：文字、要点统一缓动与逐条错峰；光标缓动 + 点击波纹；真实 UI 的高亮框/轻暗角 spotlight；数字与图表所在区域被镜头强调；一次真实点击后的即时 ✓、计数、toast 都有对应反馈。
- **记录感**：手机内所有界面均为对未修改 App 的真实点击截图（Playwright + Edge，viewport 390×844、DSF 2 → 780×1688 PNG）。stage 只负责版式、镜头、光标、高亮等叠加层，不生成或改写 App UI。
- 没有使用“AI / 智能 / 自动加重 / 训练建议”等功能表述；无账号、云同步、社交等不实暗示。

## 实际分镜时间轴（83.00 秒）

| 时间 | 场景 | 标题 / 画面 | 底部字幕 |
|---|---|---|---|
| 0.0–4.0 | S0 开场 | **GymPlanner** / 只记事实的健身记录；手机从下方浮入 | 自己写的健身记录 App · 纯本地 · 无账号 · 无网络 |
| 4.0–14.2 | S1 一卡一天 | 一天的训练，**一张卡**；记录页滚到今日卡，推近表格 | 12月18日 · 胸 + 肱三 + 腹 · 5 个动作 · 15 组 · 57 分钟 |
| 14.2–19.1 | S2 选训练日 | 选训练日：**推 / 拉 / 腿**；点「推」→ 点「生成训练清单」 | 也可以自定义部位，或挑一个过去的日期补录 |
| 19.1–27.1 | S3 双击加入 | 单击只是试按，**双击才加入**；单击反馈后双击「杠铃卧推」、再双击「上斜哑铃卧推」 | 单击只是试按，双击才加入；加入的先后，就是训练的顺序 |
| 27.1–36.4 | S4 点次数即记录 | 点一下次数，就**记好了**；点开第 1 组 → 点 12 → ✓；第 2 组 → 点 11 → ✓；累计 1.0 t | 点一下次数，自动打勾；自重动作重量留 0 也能记 |
| 36.4–41.1 | S5 加一组 | 组数，**现场加**；点「加一组」出现第 4 行 | 组数现场加，顺序长按拖动，不想练的动作左滑退回 |
| 41.1–47.7 | S6 结束保存 | 结束，**即保存**；点 ✓ → 「已保存」总结（2 组 / 1.0 t / PR 1 项）→ 返回记录，今日卡并进新记录 | 今天这张卡，已经并进原来那一天的记录里 |
| 47.7–57.8 | S7 动作详情 | 每个动作，**都有迹可查**；计划页 → 杠铃卧推详情：单位 kg/lbs/片、历史最大容量、容量趋势、历史记录 | 从历史最大容量到容量趋势、历史记录，全在这一个动作下 |
| 57.8–65.8 | S8 多选复制 | 选两天，**复制成一段文字**；跨日期多选 → 点复制 → 左侧浮出真实 `buildLogsText` 文本卡 | 动作 · 组数 · 重量 · 次数 · RIR，列是对齐的 |
| 65.8–71.0 | S9a 日历 | 练了哪天，**一目了然**；月 → 周 → 年 → 点 12月16日看日详情 | 有训练的日子，日历上会亮起一个蓝点 |
| 71.0–77.3 | S9b 统计 | 统计：**只汇总事实**；累计 9 天 / 9 次 / 135 组 / 34.2 t、部位分布、8 周柱状、纪录 | 没有「应该练什么」，只有你练过的 |
| 77.3–83.0 | S10 收尾 | **只记事实 / 不做建议 / 数据在你手里**；自动备份说明 → GymPlanner + 想试的找我要安装包 → 淡出 | 只记事实 · 不做建议 · 数据在你手里 → GymPlanner · 只记事实的健身记录 |

### 数据口径说明

- 演示数据由 `docs/make-demo-state.js` 在录制当天生成：`2026-12-18` 为今天；9 天 9 次训练、135 组、34.2 t、17 个动作、18 组按片、53 个 PR。
- S1–S6 是连续的一套“开始一次训练并保存”的状态：S6 的点 12 → 点 11 真实让顶部变成 `已记 1 组 · 540 kg` → `已记 2 组 · 1.0 t`，已保存总结为 `2 组 / 1.0 t / PR 1 项`，返回后今日卡里可见合并后的记录。
- S7–S9 为了让动作详情、复制、日历、统计有完整内容，分别从重新注入的**基准演示数据**开新页面捕获（因此统计页仍是 9 天 / 135 组 / 34.2 t）。它们都是真实界面状态，但不是 S6 保存后的那一份内存状态。
- S5 的「加一组」是实际点击；「长按拖动排序」「左滑退回」按交接书允许的方式只用字幕/文案标注，未伪造 drag/swipe 动画。
- 截图内出现的 `540 kg`、`1.0 t`、`PR 1 项` 等是真实过程态，只出现在画面里，没有被写进字幕当作卖点。

## 制作路线与文件

```
docs/video/
  GymPlanner-demo.mp4     ← 成片（保留）
  cover.png               ← 封面（保留）
  README.md               ← 本文件
  capture.js              ← Playwright 驱动真实 App，真实点击，保存 31 张截图到 shots/
  shots/*.png             ← 31 张 780×1688 真实界面状态截图 + meta.json（UI 元素位置）
  stage.html/.css/.js     ← 1920×1080 的 deterministic stage；所有状态由 __seek(ms) 唯一决定
  make_assets.py          ← 生成 assets/grain.png
  make_bgm.py             ← numpy 合成 83.00 秒 BGM（无外部采样）
  bgm.wav                 ← 合成的 44.1 kHz/16-bit/stereo BGM
  render.js               ← 逐帧 __seek(ms) → Edge 截图 JPEG
  encode.js               ← ffmpeg 合成：H.264 CRF22 + AAC，BT.709 yuv420p，faststart
  qa/                     ← 机检报告、抽帧、构图接触表、截图/复制文本
  node_modules/           ← playwright-core（已装；可重装）
  tools/                  ← imageio-ffmpeg（含 ffmpeg 可执行文件）+ ffmpeg-path.txt
  frames/                 ← 2490 张逐帧 JPEG；验收后已删除，可重跑 render.js 再生成
```

- `capture.js` 中逐项断言了关键状态：单击后 activeIds 仍为 0，双击后为 1，第二下后为 2；重量 45；加一组后为 4 行；保存后 `state.logs` 为 10、草稿清空；多选复制结果与剪贴板一致（`qa/capture-log.json`、`qa/copied-text.txt`）。
- `stage.js` 的镜头、缩放、光标路径、高亮框、波纹、光场、字幕全部是 `t` 的纯函数；没有 CSS transition/animation，也没有 rAF 驱动，重放逐帧确定。`qa/audit_stage.cjs` 对 0–83s 每 0.05s 扫描：无文字出界、无文案压到手机、无字幕溢出、无转场暗缺口（`qa/audit_stage.txt`，ISSUES 0）。
- 样式表/文字使用本机 `Noto Sans SC` / `Microsoft YaHei` / `Consolas` 等系统字体，无联网素材；BGM 由脚本合成，无版权费用。
- App 源码未改：根目录源码 + `android/` 共 20 个文件的 SHA-256 与录制前一致（`qa/source-hashes-before.txt` / `after.txt`）。

## 重跑命令（Windows PowerShell）

以下路径是本次机器上的绝对路径；换机器时改成对应路径。

```powershell
$ROOT  = 'C:\Users\CJY\WorkBuddy\2026-10-20-23-48-23\gym-app'
$VIDEO = "$ROOT\docs\video"
$RT    = 'C:\Users\CJY\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies'
$NODE  = "$RT\node\bin\node.exe"
$PY    = "$RT\python\python.exe"

# 1) 录制当天刷新演示数据（日期以今天为基准）
& $NODE "$ROOT\docs\make-demo-state.js"

# 2) 在 gym-app 根启动静态服务（另开一个终端/后台保持运行）
& $PY -m http.server 8765 --bind 127.0.0.1 --directory $ROOT

# 3) 真实点击并截取界面 → shots/ + meta.json
Set-Location $VIDEO
& $NODE capture.js

# 4) 生成颗粒纹理 + 合成 BGM
& $PY make_assets.py
& $PY make_bgm.py

# 5) 2490 帧逐帧渲染（约 2 分钟，本机实测 ~22 fps）→ frames/00000.jpg … 02489.jpg
& $NODE render.js

# 6) 合成成片（CRF22，默认值；约 30–40 秒）→ GymPlanner-demo.mp4
& $NODE encode.js

# 7) 抽封面 + 机检
$FF = (Get-Content "$VIDEO\tools\ffmpeg-path.txt" -Raw).Trim()
& $FF -hide_banner -loglevel error -y -ss 1.8 -i "$VIDEO\GymPlanner-demo.mp4" -frames:v 1 -c:v png "$VIDEO\cover.png"
& $PY qa\verify_final.py
& $NODE qa\audit_stage.cjs
```

依赖如果在别的机器上不存在，在本目录重装：

```powershell
# Node 侧：播放真实 Edge（本机已装 msedge）即可，无需下载 Chromium
& npm.cmd install playwright-core

# ffmpeg：已安装到 tools/pydeps（imageio-ffmpeg 自带静态 ffmpeg）
# 路径写入 tools/ffmpeg-path.txt；重装可用：
& $PY -m pip install --target "$VIDEO\tools\pydeps" imageio-ffmpeg
```

说明：`encode.js` 读取 `frames/%05d.jpg`（Playwright JPEG，quality 93）和 `bgm.wav`，输出严格 1920×1080、30 fps、2490 帧、83.00 秒。`encode.js` 里 JPEG → BT.709 limited-range yuv420p 的转换是必要的，否则 ffmpeg 会标成 yuvj420p/full-range；现在成片元数据为 `yuv420p(tv, bt709/unknown/unknown, progressive)`。

## 验收证据

- 成片抽帧 27 张：`qa/final-frames/`（对应时间点 2.0 / 8.8 / 11.5 / 16.4 / 21.3 / 22.5 / 30.8 / 34.2 / 39.2 / 44.6 / 46.5 / 51.7 / 56.9 / 59.15 / 60.35 / 62.5 / 66.4 / 68.3 / 69.5 / 70.8 / 71.8 / 73.5 / 74.8 / 76.3 / 78.8 / 81.4 / 82.6 秒）。
- 三张抽帧接触表：`qa/final-sheet-1.png`（开场～记录）、`qa/final-sheet-2.png`（加组～复制文本卡）、`qa/final-sheet-3.png`（日历～片尾淡出）。
- `qa/final-verify.json`：格式、帧数、faststart、解码、封面、响度的全部机检项为 true。
- `qa/final-psnr.txt`：与源帧 PSNR 平均 42.54 dB，最低 41.46 dB。
- `qa/capture-console.txt`：31 个真实截图状态；`qa/capture-log.json`：状态断言与真实复制文本。
- `qa/final-sha256.txt`：成片 SHA-256。
