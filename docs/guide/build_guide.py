"""Build the single-file, illustrated GymPlanner quick-start guide.

Screenshots are taken from docs/video/shots (real UI, captured with Playwright).
They are lightly downscaled and embedded as data URIs so the HTML is one portable file.
"""
from __future__ import annotations

import base64
import html
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
SHOTS = HERE.parent / "video" / "shots"
IMG_DIR = HERE / "img"
OUT = HERE / "GymPlanner-Quickstart.html"
IMG_DIR.mkdir(exist_ok=True)
QA_DIR = HERE / "qa"
QA_DIR.mkdir(exist_ok=True)

IMG_MAP = {
    "01-records": "训练记录首页：上方是本周概览和开始训练按钮，下方是 12 月 18 日的训练卡。",
    "04-picker-push": "开始训练页面：已选训练日“推”，日期默认今天，底部是生成训练清单按钮。",
    "05-session-pool": "训练页的可选动作列表，点击前各动作都还在候选池里。",
    "06-session-one": "双击杠铃卧推后，它变成上方的一张记录卡，计时从 00:00 开始。",
    "10-session-rep12": "点选 12 次后第一组自动打勾，顶部显示已记 1 组、540 kg。",
    "12-session-more": "点击加一组后，杠铃卧推卡片里多出第 4 组。",
    "13-summary": "已保存总结页：完成组数 2、总容量 1.0 t、PR 1 项。",
    "14-records-saved": "返回记录页：今天的训练卡已经包含刚保存的记录。",
    "21-calendar-month": "训练日历月视图：2026 年 12 月有 6 个训练日带蓝点。",
    "22-calendar-week": "训练日历周视图：列出 12 月 13 日到 19 日每天的记录。",
    "23-calendar-year": "训练日历年视图：2026 年 12 个月的小格总览。",
    "24-calendar-day": "点开 12 月 16 日后的当天训练记录。",
    "25-stats-top": "训练统计页顶部：累计 9 天、9 次、135 组、34.2 t，以及部位分布。",
    "26-stats-parts": "训练统计的部位分布与近 8 周训练次数。",
    "27-stats-weekly": "训练统计的近 8 周次数与近 6 个月训练天数。",
    "28-stats-records": "训练统计的常练动作与纪录。",
}


def prepare_images():
    for name, alt in IMG_MAP.items():
        src = SHOTS / f"{name}.png"
        dst = IMG_DIR / f"{name}.jpg"
        im = Image.open(src).convert("RGB")
        if im.width != 600:
            im = im.resize((600, round(im.height * 600 / im.width)), Image.Resampling.LANCZOS)
        im.save(dst, "JPEG", quality=88, optimize=True, progressive=True)
        print(f"{dst.name}: {dst.stat().st_size / 1024:.1f} KiB")


def data_uri(name: str) -> str:
    return "data:image/jpeg;base64," + base64.b64encode((IMG_DIR / f"{name}.jpg").read_bytes()).decode("ascii")


def phone(name: str) -> str:
    return f'<div class="phone"><img src="{data_uri(name)}" width="600" height="1298" alt="{html.escape(IMG_MAP[name])}"></div>'


def single(name: str, caption: str) -> str:
    return f'<figure class="step-media single">{phone(name)}<figcaption>{caption}</figcaption></figure>'


def pair(a: str, ca: str, b: str, cb: str) -> str:
    return (
        '<figure class="step-media pair"><div class="pair-grid">'
        f'<div class="pair-item">{phone(a)}<figcaption>{ca}</figcaption></div>'
        f'<div class="pair-item">{phone(b)}<figcaption>{cb}</figcaption></div>'
        '</div></figure>'
    )


def gallery(items: list[tuple[str, str]]) -> str:
    return '<div class="gallery">' + "".join(
        f'<figure class="shot">{phone(name)}<figcaption>{caption}</figcaption></figure>' for name, caption in items
    ) + "</div>"


CSS = r'''
:root {
  --bg: #f3f7fb;
  --paper: #ffffff;
  --ink: #0e1b2c;
  --body: #344558;
  --muted: #6c7e92;
  --line: #dce5ef;
  --blue: #1768d4;
  --sky: #5eb2ff;
  --navy: #0c1a2c;
  --soft: #eaf4ff;
}
* { box-sizing: border-box; }
html { font-size: 17px; -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: linear-gradient(180deg, #f8fbff 0%, var(--bg) 28rem, #f6f9fc 100%);
  color: var(--ink);
  font-family: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
  font-size: 1rem;
  line-height: 1.78;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
a { color: inherit; }
img { max-width: 100%; }
.page { max-width: 63.5rem; margin: 0 auto; padding: 2rem 2.2rem 3.6rem; }

/* ---- hero ---- */
.hero {
  display: grid; grid-template-columns: minmax(0, 1fr) 18rem; gap: 3.3rem; align-items: center;
  padding: 1.4rem 1.2rem 2.8rem; margin: 0 -1.2rem;
  border-bottom: 1px solid var(--line);
  background: radial-gradient(23rem 18rem at 86% 38%, rgba(94,178,255,.17), rgba(94,178,255,0) 70%);
}
.eyebrow {
  display: flex; align-items: center; gap: .62rem; color: var(--blue);
  font-size: .79rem; font-weight: 700; letter-spacing: .09em;
}
.eyebrow::before { content: ""; width: 1.45rem; height: .16rem; border-radius: 99px; background: var(--blue); }
.hero h1 {
  margin: 1.25rem 0 1rem; color: #0a182a; font-size: 4.45rem; font-weight: 800;
  letter-spacing: -.055em; line-height: 1.15; white-space: nowrap;
}
.hero h1 .mark { color: var(--blue); }
.lead { margin: 0; color: var(--body); font-size: 1.3rem; line-height: 1.72; letter-spacing: .005em; }
.facts { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: 1.55rem; }
.fact {
  display: inline-flex; align-items: center; height: 2.1rem; padding: 0 .86rem;
  border: 1px solid var(--line); border-radius: 99px; background: rgba(255,255,255,.65);
  color: var(--body); font-size: .82rem; font-weight: 500; white-space: nowrap;
}
.install { margin: 1rem 0 0; color: var(--muted); font-size: .87rem; }
.hero-figure { margin: 0; display: flex; flex-direction: column; align-items: center; position: relative; }
.hero-figure::before {
  content: ""; position: absolute; z-index: -1; top: 8%; left: 50%; width: 19rem; height: 19rem;
  transform: translateX(-50%); border-radius: 50%; background: radial-gradient(circle, rgba(94,178,255,.27), rgba(94,178,255,0) 68%);
}
.hero-figure figcaption { margin-top: .72rem; color: var(--muted); font-size: .78rem; }

/* ---- phones ---- */
.phone {
  width: 100%; padding: .52rem; border-radius: 2.25rem; background: linear-gradient(145deg, #263448 0%, #0a111c 28%, #101c2d 70%, #25364e 100%);
  box-shadow: 0 1.85rem 3.1rem -1.45rem rgba(19,48,88,.55), 0 .7rem 1.3rem -0.65rem rgba(19,48,88,.28), inset 0 0 0 1px rgba(255,255,255,.2);
}
.phone img { display: block; width: 100%; height: auto; border-radius: 1.76rem; background: #070b12; }

/* ---- contents ---- */
.toc { display: flex; flex-wrap: wrap; gap: .35rem 1.5rem; align-items: center; padding: 1.05rem .15rem .2rem; color: var(--muted); font-size: .84rem; }
.toc strong { color: var(--ink); font-weight: 650; margin-right: .15rem; }
.toc a { text-decoration: none; color: var(--body); border-bottom: 1px solid transparent; }
.toc a:hover { color: var(--blue); border-bottom-color: var(--blue); }

/* ---- headings ---- */
.section-head { padding-top: 4rem; padding-bottom: 1.5rem; }
.kicker { color: var(--blue); font-size: .76rem; font-weight: 700; letter-spacing: .12em; line-height: 1.4; }
.section-head h2 { margin: .55rem 0 .65rem; color: #0a182a; font-size: 2.7rem; line-height: 1.3; font-weight: 800; letter-spacing: -.035em; }
.section-head p { margin: 0; max-width: 48rem; color: var(--body); font-size: 1.06rem; line-height: 1.85; }

/* ---- steps ---- */
.step {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3.4rem; align-items: center;
  padding: 2.7rem 0; border-top: 1px solid var(--line);
}
.step-copy { min-width: 0; }
.step-no { color: var(--blue); font-family: "Cascadia Mono", "Consolas", monospace; font-size: .74rem; font-weight: 700; letter-spacing: .11em; }
.step h3 { margin: .36rem 0 .7rem; color: #0a182a; font-size: 1.86rem; line-height: 1.4; font-weight: 750; letter-spacing: -.025em; }
.step p { margin: 0 0 .55rem; color: var(--body); font-size: 1.04rem; line-height: 1.85; }
.step b { color: #0b2745; font-weight: 650; }
.tip {
  margin-top: 1rem; padding: .55rem .9rem .55rem 1rem; border-left: .18rem solid var(--sky);
  background: var(--soft); border-radius: 0 .55rem .55rem 0; color: #345b7d !important; font-size: .88rem !important; line-height: 1.75 !important;
}
.step-media { margin: 0; display: flex; flex-direction: column; align-items: center; }
.step-media.single { width: 18rem; }
.step-media.pair { width: 26rem; }
.pair-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .9rem; width: 100%; }
.pair-item { min-width: 0; }
.pair-item .phone { padding: .42rem; border-radius: 1.75rem; }
.pair-item .phone img { border-radius: 1.38rem; }
.step-media figcaption { margin-top: .7rem; max-width: 100%; color: var(--muted); font-size: .79rem; line-height: 1.6; text-align: center; text-wrap: balance; }
.pair-item figcaption { margin-top: .58rem; font-size: .76rem; }

/* ---- galleries ---- */
.gallery { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1.2rem; margin-top: 1.7rem; align-items: start; }
.shot { margin: 0; min-width: 0; }
.shot .phone { padding: .46rem; border-radius: 1.95rem; box-shadow: 0 1.45rem 2.4rem -1.25rem rgba(19,48,88,.45), 0 .45rem 1.1rem -.6rem rgba(19,48,88,.2), inset 0 0 0 1px rgba(255,255,255,.2); }
.shot .phone img { border-radius: 1.52rem; }
.shot figcaption { margin: .72rem auto 0; max-width: 95%; color: var(--muted); font-size: .78rem; line-height: 1.6; text-align: center; }
.pullquote { margin: 1.8rem 0 0; padding-left: 1rem; border-left: .18rem solid var(--sky); color: #324b66; font-size: 1.15rem; font-weight: 500; line-height: 1.65; }

/* ---- more cards ---- */
.more-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-top: 1.7rem; }
.mini { padding: 1.35rem 1.35rem 1.25rem; border: 1px solid var(--line); border-radius: 1.25rem; background: rgba(255,255,255,.74); box-shadow: 0 .35rem .9rem rgba(24,54,90,.045); }
.mini-k { color: var(--blue); font-size: .68rem; font-weight: 700; letter-spacing: .1em; line-height: 1.4; }
.mini h3 { margin: .4rem 0 .45rem; color: #0a182a; font-size: 1.22rem; line-height: 1.4; font-weight: 700; letter-spacing: -.02em; }
.mini p { margin: 0; color: var(--body); font-size: .9rem; line-height: 1.78; }

/* ---- cheat sheet ---- */
.cheatsheet {
  margin-top: 4.4rem; padding: 2.7rem 3rem 2.3rem; border-radius: 1.8rem; color: #e8f4ff;
  background: radial-gradient(32rem 20rem at 100% 0%, rgba(94,178,255,.24), rgba(94,178,255,0) 70%), linear-gradient(138deg, #0a1728 0%, #0e223a 100%);
  box-shadow: 0 1.8rem 3.4rem -2rem rgba(12,45,88,.6);
}
.cheatsheet .kicker { color: #88c9ff; }
.cheatsheet h2 { margin: .5rem 0 2rem; color: #f4faff; font-size: 2.1rem; line-height: 1.35; letter-spacing: -.025em; font-weight: 750; }
.cs-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.cs-item { padding: 0 1.6rem; border-left: 1px solid rgba(163,211,255,.18); min-width: 0; }
.cs-item:first-child { padding-left: 0; border-left: 0; }
.cs-item b { display: block; color: #d5ecff; font-size: 1.55rem; line-height: 1.4; font-weight: 700; letter-spacing: -.015em; white-space: nowrap; }
.cs-item span { display: block; margin-top: .4rem; color: #94b8d8; font-size: .88rem; line-height: 1.6; }
.cs-foot { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; margin-top: 2.1rem; padding-top: 1.18rem; border-top: 1px solid rgba(163,211,255,.16); }
.cs-foot strong { color: #dff0ff; font-size: 1.16rem; font-weight: 650; letter-spacing: -.01em; }
.cs-foot span { color: #8cb2d2; font-size: .82rem; }
.footer { display: flex; justify-content: space-between; gap: 1rem; margin-top: 1.35rem; padding: 0 .1rem; color: var(--muted); font-size: .76rem; line-height: 1.7; }

/* ---- responsive screen ---- */
@media screen and (max-width: 900px) {
  .page { padding: 1.2rem 1.2rem 2.5rem; }
  .hero { grid-template-columns: minmax(0, 1fr); gap: 1.8rem; padding: 1rem .4rem 1.8rem; margin: 0 -.4rem; }
  .hero h1 { font-size: clamp(2.9rem, 10vw, 4.3rem); white-space: normal; }
  .lead { font-size: 1.13rem; }
  .hero-figure { width: 16.5rem; max-width: 100%; justify-self: center; }
  .step { gap: 1.6rem; padding: 1.9rem 0; }
  .step-copy { order: 1; }
  .step-media { order: 2; justify-self: center; }
  .step { grid-template-columns: minmax(0, 1fr); }
  .step-media.single { width: 17rem; }
  .step-media.pair { width: min(100%, 23rem); }
  .section-head { padding-top: 2.8rem; }
  .section-head h2 { font-size: 2.17rem; }
  .section-head p { font-size: 1rem; }
  .gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.25rem .85rem; margin-top: 1.35rem; }
  .shot .phone { border-radius: 1.72rem; padding: .4rem; }
  .shot .phone img { border-radius: 1.34rem; }
  .shot figcaption { font-size: .8rem; margin-top: .6rem; }
  .more-grid { grid-template-columns: minmax(0, 1fr); }
  .cheatsheet { margin-top: 2.8rem; padding: 2rem 1.5rem 1.75rem; border-radius: 1.4rem; }
  .cheatsheet h2 { font-size: 1.72rem; margin-bottom: 1.4rem; }
  .cs-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem 1rem; }
  .cs-item, .cs-item:first-child { padding: 0; border-left: 0; }
  .cs-item b { font-size: 1.27rem; }
  .cs-item span { font-size: .82rem; }
  .cs-foot { flex-direction: column; gap: .25rem; margin-top: 1.5rem; padding-top: .9rem; }
  .footer { flex-direction: column; gap: .15rem; }
  .toc { gap: .25rem 1rem; padding-top: .7rem; }
}
@media screen and (max-width: 420px) {
  .eyebrow { font-size: .72rem; }
  .hero h1 { font-size: 2.7rem; }
  .lead br { display: none; }
  .gallery { gap: 1rem .6rem; }
  .shot figcaption { font-size: .75rem; }
}

/* ---- print / PDF (A4) ---- */
@page { size: A4; margin: 13mm 12mm 14mm 12mm; }
@media print {
  html { font-size: 11.4px; }
  body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { max-width: none; width: auto; margin: 0; padding: 0; }
  .toc { display: none; }
  .hero {
    min-height: 248mm; margin: 0; padding: 28mm 0 0; border-bottom: 0; page-break-after: always; break-after: page;
    grid-template-columns: minmax(0, 1fr) 18.5rem; gap: 2.4rem; align-items: center; background: none;
  }
  .hero h1 { font-size: 4.7rem; white-space: nowrap; }
  .lead { font-size: 1.42rem; }
  .facts { margin-top: 1.8rem; }
  .hero-figure::before { display: none; }
  .section-head { padding-top: 0; padding-bottom: 1rem; break-after: avoid; page-break-after: avoid; }
  .section-head h2 { font-size: 2.65rem; }
  .section-head p { font-size: 1.04rem; }
  .step { padding: 1.35rem 0; gap: 2.3rem; break-inside: avoid; page-break-inside: avoid; }
  .step-media.single { width: 15.8rem; }
  .step-media.pair { width: 23.5rem; }
  .step h3 { font-size: 1.72rem; }
  .step p { font-size: 1rem; line-height: 1.75; margin-bottom: .42rem; }
  .step-media figcaption { font-size: .78rem; }
  .gallery { gap: .9rem; margin-top: 1.25rem; break-inside: avoid; page-break-inside: avoid; }
  .shot .phone { padding: .42rem; border-radius: 1.8rem; }
  .shot figcaption { font-size: .73rem; }
  /* Cover, then 5 steps flow across pages 2–4; calendar follows step 5 on page 4. */
  #stats { break-before: page; page-break-before: always; }
  #calendar .section-head { padding-top: 1.1rem; }
  #more .section-head { padding-top: 1.35rem; padding-bottom: .85rem; }
  .more-grid { gap: .85rem; break-inside: avoid; }
  .mini { padding: 1.05rem 1rem 1rem; }
  .mini p { font-size: .89rem; }
  .cheatsheet { margin-top: 1.2rem; padding: 1.55rem 2.2rem 1.25rem; break-inside: avoid; page-break-inside: avoid; }
  .cheatsheet h2 { font-size: 1.9rem; margin-bottom: 1.5rem; }
  .cs-item { padding: 0 1.1rem; }
  .cs-item b { font-size: 1.35rem; }
  .cs-item span { font-size: .82rem; }
  .cs-foot { margin-top: 1.2rem; padding-top: .65rem; }
  .footer { margin-top: .32rem; font-size: .72rem; }
  a { text-decoration: none; color: inherit; }
}
'''

HTML = r'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GymPlanner 使用说明 · 把今天练的，记下来</title>
<meta name="description" content="GymPlanner 简明使用说明：完整记录一次训练，查看日历与统计。">
<meta name="theme-color" content="#f3f7fb">
<style>@@CSS@@</style>
</head>
<body>
<main class="page">

<header class="hero">
  <div class="hero-copy">
    <div class="eyebrow">GymPlanner · 使用说明</div>
    <h1>把今天练的，<br><span class="mark">记下来。</span></h1>
    <p class="lead">从第一次打开 App，到保存一次完整训练；<br>再去日历和统计里，看看自己练过的痕迹。</p>
    <div class="facts">
      <span class="fact">约 2 分钟读完</span>
      <span class="fact">16 张真实界面</span>
      <span class="fact">纯本地</span>
      <span class="fact">无需账号</span>
    </div>
    <p class="install">装好 APK 打开即可。无需登录，记录只保存在本机。</p>
  </div>
  <figure class="hero-figure">
    @@HERO@@
    <figcaption>首页 · 训练记录</figcaption>
  </figure>
</header>

<nav class="toc" aria-label="本页内容">
  <strong>本页内容</strong>
  <a href="#record">记录一次训练</a>
  <a href="#calendar">日历</a>
  <a href="#stats">统计</a>
  <a href="#more">更多功能</a>
</nav>

<section id="record">
  <div class="section-head">
    <div class="kicker">01 / 完整记录一次训练</div>
    <h2>从首页，到「已保存」</h2>
    <p>跟着这 5 步，完整记录一次训练。</p>
  </div>

  <article class="step">
    <div class="step-copy">
      <div class="step-no">STEP 01</div>
      <h3>选好今天练什么</h3>
      <p>首页点<b>「＋ 开始训练」</b>。选日期：默认今天，也可以回选过去的日子补录。</p>
      <p>再点<b>「推 / 拉 / 腿」</b>，或自己勾选部位；最后点<b>「生成训练清单」</b>。</p>
      <p class="tip"><b>推</b> = 胸 · 肩 · 肱三 · 腹</p>
    </div>
    @@STEP1@@
  </article>

  <article class="step">
    <div class="step-copy">
      <div class="step-no">STEP 02</div>
      <h3>双击，动作才加入</h3>
      <p>训练页下面是「可选动作」。同一行快速点两下，它才会变成上方的记录卡，并按加入的先后排列。</p>
      <p>第一次双击，计时从 <b>00:00</b> 开始。</p>
      <p class="tip"><b>单击</b>只是轻触反馈，不会加入。</p>
    </div>
    @@STEP2@@
  </article>

  <article class="step">
    <div class="step-copy">
      <div class="step-no">STEP 03</div>
      <h3>点一下次数，就记好了</h3>
      <p>点卡片里的一组，展开编辑区。在 <b>5–15</b> 的次数预设里点一下，这组就记下并自动打勾 ✓；顶部同步显示组数与容量。</p>
      <p>重量可以改，RIR 可以选，也可以不记。</p>
      <p class="tip">自重动作，重量留 <b>0</b> 也能记。</p>
    </div>
    @@STEP3@@
  </article>

  <article class="step">
    <div class="step-copy">
      <div class="step-no">STEP 04</div>
      <h3>加一组，接着记</h3>
      <p>下一组接着展开点次数。想多练一组，点卡片底部的<b>「＋ 加一组」</b>。</p>
      <p>长按卡片可以拖动排序，左滑卡片可以退回候选动作。</p>
    </div>
    @@STEP4@@
  </article>

  <article class="step">
    <div class="step-copy">
      <div class="step-no">STEP 05</div>
      <h3>练完，右上角 ✓ 保存</h3>
      <p>点训练页右上角的 <b>✓</b>。总结页显示完成组数、总容量和 PR 数。</p>
      <p>点「返回记录」，这次训练已经并进今天的那张卡。</p>
      <p class="tip">同一天练两次，会合并到同一张卡。</p>
    </div>
    @@STEP5@@
  </article>
</section>

<section id="calendar" class="view-section">
  <div class="section-head">
    <div class="kicker">02 / 回看</div>
    <h2>日历：练了哪天，一目了然</h2>
    <p>记录页左上角是日历入口。年 / 月 / 周 / 日，四种视图随意切换；有训练的日子会亮起一个蓝点。点任意一天，看当天的记录。</p>
  </div>
  @@CAL@@
</section>

<section id="stats" class="view-section">
  <div class="section-head">
    <div class="kicker">03 / 回看</div>
    <h2>统计：只汇总你练过的</h2>
    <p>从底部进入「计划」页，点左上角的统计图标。累计天数、次数、组数、容量，还有部位分布、近 8 周次数、近 6 月天数、常练动作和纪录。</p>
  </div>
  @@STATS@@
  <p class="pullquote">没有「应该练什么」，只有你练过的。</p>
</section>

<section id="more">
  <div class="section-head">
    <div class="kicker">04 / 更多</div>
    <h2>还有这些常用功能</h2>
  </div>
  <div class="more-grid">
    <div class="mini">
      <div class="mini-k">DETAIL</div>
      <h3>动作详情</h3>
      <p>训练中点动作名，或在计划页点动作卡。重量单位 kg / lbs / 片、历史最大容量、容量趋势和历史记录，都在一页。</p>
    </div>
    <div class="mini">
      <div class="mini-k">COPY</div>
      <h3>多选复制</h3>
      <p>记录页卡片右上角的方框可跨日期多选。点底部「复制」，得到对齐的纯文本；动作、组数、重量、次数、RIR 全部保留。</p>
    </div>
    <div class="mini">
      <div class="mini-k">BACKUP</div>
      <h3>自动备份</h3>
      <p>每次结束训练，自动备份到手机存储；保留最近 7 份。</p>
    </div>
  </div>
</section>

<section class="cheatsheet" aria-labelledby="cheat-title">
  <div class="kicker">QUICK REMINDER</div>
  <h2 id="cheat-title">四件事，就够开始。</h2>
  <div class="cs-grid">
    <div class="cs-item"><b>双击</b><span>加入动作</span></div>
    <div class="cs-item"><b>点次数</b><span>自动打勾</span></div>
    <div class="cs-item"><b>＋ 加一组</b><span>多记一组</span></div>
    <div class="cs-item"><b>右上角 ✓</b><span>结束保存</span></div>
  </div>
  <div class="cs-foot"><strong>GymPlanner</strong><span>只记事实的健身记录</span></div>
</section>

<footer class="footer">
  <span>界面截图来自 GymPlanner 真实界面 · 示例数据仅用于说明</span>
  <span>v4.7-alpha</span>
</footer>

</main>
</body>
</html>
'''

def build():
    prepare_images()
    doc = HTML.replace("@@CSS@@", CSS)
    doc = doc.replace("@@HERO@@", phone("01-records"))
    doc = doc.replace("@@STEP1@@", single("04-picker-push", "选「推」后，部位会自动选中；日期默认今天。"))
    doc = doc.replace("@@STEP2@@", pair("05-session-pool", "双击前 · 可选动作", "06-session-one", "双击后 · 出现记录卡，计时开始"))
    doc = doc.replace("@@STEP3@@", single("10-session-rep12", "点「12」→ 自动打勾；顶部显示已记 1 组 · 540 kg。"))
    doc = doc.replace("@@STEP4@@", single("12-session-more", "点「＋ 加一组」后，多出第 4 行。"))
    doc = doc.replace("@@STEP5@@", pair("13-summary", "已保存 · 总结页", "14-records-saved", "返回记录 · 今天的卡已更新"))
    doc = doc.replace("@@CAL@@", gallery([
        ("21-calendar-month", "月：有训练的日期有蓝点"),
        ("22-calendar-week", "周：一周的记录一条条看"),
        ("23-calendar-year", "年：12 个月的小格总览"),
        ("24-calendar-day", "点开某天，看当天记录"),
    ]))
    doc = doc.replace("@@STATS@@", gallery([
        ("25-stats-top", "累计天数 / 次数 / 组数 / 容量"),
        ("26-stats-parts", "部位分布，按组数统计"),
        ("27-stats-weekly", "近 8 周次数、近 6 月天数"),
        ("28-stats-records", "常练动作与纪录"),
    ]))
    OUT.write_text(doc, encoding="utf-8")
    print("wrote", OUT, f"{OUT.stat().st_size/1024/1024:.2f} MiB")


if __name__ == "__main__":
    build()
