// 外观偏好与底栏透镜。透镜只装饰现有按钮，路由重绘时接续上一帧。
const atlasEffects = (() => {
  const root = document.documentElement;
  const appearance = {
    "reduce-motion": { attribute: "motion", value: "reduce" },
    "reduce-transparency": { attribute: "opacity", value: "solid" }
  };
  for (const [key, option] of Object.entries(appearance)) {
    try { option.local = localStorage.getItem("form-atlas." + key) === "true"; }
    catch (_) { option.local = false; }
    option.media = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-" + key.replace("reduce-", "reduced-") + ": reduce)") : null;
  }

  const position = { value: 0, speed: 0, target: 0, stiffness: 330, damping: 30 };
  const tension = { value: 0, speed: 0, target: 0, stiffness: 400, damping: 19 };
  const glint = { value: 0, speed: 0, target: 0, stiffness: 250, damping: 23 };
  const springs = [position, tension, glint];
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const reduced = () => root.dataset.motion === "reduce";
  const supportsInk = window.CSS?.supports?.("clip-path", "inset(0 round 1px)") ||
    window.CSS?.supports?.("-webkit-clip-path", "inset(0 round 1px)");
  let bar, lens, ink, metrics, press, frame, lastTime;
  const observer = typeof window.ResizeObserver === "function" ? new ResizeObserver(measure) : null;

  function measure() {
    if (!bar) return;
    const tabs = bar.querySelectorAll(".tab-item");
    const first = tabs[0], last = tabs[tabs.length - 1];
    if (!first?.offsetWidth || !last) return;
    const start = first.offsetLeft + first.offsetWidth / 2;
    const end = last.offsetLeft + last.offsetWidth / 2;
    const width = first.offsetWidth - 8;
    const top = first.offsetTop + 3, height = first.offsetHeight - 6;
    metrics = {
      start, width, top, height, step: (end - start) / (tabs.length - 1),
      minX: first.offsetLeft + 2, maxX: last.offsetLeft + last.offsetWidth - 2,
      barWidth: bar.clientWidth, barHeight: bar.clientHeight
    };
    lens.style.left = "0";
    lens.style.width = width + "px";
    lens.style.top = top + "px";
    lens.style.height = height + "px";
    paint();
    if (ink) bar.classList.add("has-nav-ink");
  }

  function paint() {
    if (!lens || !metrics) return;
    const { start, width, top, height, step, minX, maxX, barWidth, barHeight } = metrics;
    const speed = Math.tanh(position.speed * .13);
    const strain = clamp(tension.value + Math.abs(speed) * .4, -.25, .56);
    const scaleX = 1 + strain, scaleY = 1 - strain * .43;
    const half = width * scaleX / 2;
    const center = clamp(start + position.value * step - speed * 2, minX + half, maxX - half);
    lens.style.transform = "translate3d(" + (center - width / 2).toFixed(2) + "px,0,0) scale(" +
      scaleX.toFixed(4) + "," + scaleY.toFixed(4) + ")";
    lens.style.setProperty("--lens-glint-x", clamp(glint.value - speed * 10, -16, 16).toFixed(2) + "px");
    if (ink) {
      const topEdge = top + height * (1 - scaleY) / 2;
      const radius = Math.min(19, width / 2, height / 2);
      const inset = [topEdge, barWidth - center - half, barHeight - topEdge - height * scaleY, center - half]
        .map(edge => edge.toFixed(2) + "px").join(" ");
      const clip = "inset(" + inset + " round " + (radius * scaleX).toFixed(2) + "px / " + (radius * scaleY).toFixed(2) + "px)";
      ink.style.clipPath = clip;
      ink.style.webkitClipPath = clip;
    }
  }

  function tick(now) {
    frame = null;
    let remaining = lastTime == null ? 1 / 60 : clamp((now - lastTime) / 1000, 0, .05);
    lastTime = now;
    // 固定上限的时间步长让忙碌帧和高刷新率上的阻尼一致。
    while (remaining > 0) {
      const dt = Math.min(remaining, 1 / 120);
      for (const spring of springs) {
        spring.speed += ((spring.target - spring.value) * spring.stiffness - spring.speed * spring.damping) * dt;
        spring.value += spring.speed * dt;
      }
      remaining -= dt;
    }
    let moving = false;
    for (const spring of springs) {
      if (Math.abs(spring.target - spring.value) < .002 && Math.abs(spring.speed) < .03) {
        spring.value = spring.target;
        spring.speed = 0;
      } else {
        moving = true;
      }
    }
    paint();
    if (moving) frame = window.requestAnimationFrame(tick);
    else lastTime = null;
  }

  function snap() {
    if (frame != null) window.cancelAnimationFrame?.(frame);
    frame = lastTime = null;
    press = null;
    tension.target = glint.target = 0;
    for (const spring of springs) {
      spring.value = spring.target;
      spring.speed = 0;
    }
    paint();
  }

  function schedule() {
    if (reduced() || typeof window.requestAnimationFrame !== "function") snap();
    else if (frame == null && metrics) frame = window.requestAnimationFrame(tick);
  }

  function shine(event, tab) {
    const box = tab.getBoundingClientRect();
    if (box.width) glint.target = clamp((event.clientX - box.left - box.width / 2) / box.width * 30, -15, 15);
    schedule();
  }

  function mount(screen, carryPosition) {
    const previousBar = bar;
    observer?.disconnect();
    bar = Array.from(screen.children).find(node => node.classList.contains("tabbar"));
    lens = ink = metrics = null;
    if (!bar) { snap(); return; }
    const tabs = Array.from(bar.querySelectorAll(".tab-item"));
    const index = tabs.findIndex(tab => tab.getAttribute("aria-current") === "page");
    if (index < 0) { snap(); return; }
    position.target = index;
    lens = document.createElement("span");
    lens.className = "nav-lens";
    lens.setAttribute("aria-hidden", "true");
    lens.style.setProperty("--lens-rest", index);
    bar.append(lens);
    bar.classList.add("has-nav-lens");
    if (supportsInk) {
      ink = document.createElement("span");
      ink.className = "nav-lens-ink";
      ink.setAttribute("aria-hidden", "true");
      ink.inert = true;
      // 只镜像字形和线条图标。裁切随透镜移动，按钮节点和焦点始终各一份。
      tabs.forEach((tab, tabIndex) => {
        const glyph = document.createElement("span");
        glyph.className = "nav-lens-glyph";
        glyph.dataset.tab = tab.dataset.tab;
        if (tabIndex === index) glyph.dataset.current = "true";
        for (const child of tab.children) glyph.append(child.cloneNode(true));
        glyph.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
        glyph.querySelector("svg")?.setAttribute("focusable", "false");
        ink.append(glyph);
      });
      bar.append(ink);
    }
    measure();
    observer?.observe(bar);
    if (!previousBar || !carryPosition) snap();
    else schedule();

    bar.addEventListener("pointerdown", event => {
      const tab = event.target.closest(".tab-item");
      if (!tab || press || reduced() || event.button !== 0 || event.isPrimary === false) return;
      press = { id: event.pointerId, tab };
      tension.target = -.24;
      tension.speed = Math.min(tension.speed, -2.3);
      shine(event, tab);
    }, { passive: true });
    bar.addEventListener("pointermove", event => {
      if (press && press.id === event.pointerId) shine(event, press.tab);
    }, { passive: true });
  }

  function lift(event, released) {
    if (!press || (event && press.id !== event.pointerId)) return;
    press = null;
    tension.target = glint.target = 0;
    if (released) tension.speed = Math.min(7, Math.max(0, tension.speed) + 5.4);
    schedule();
  }

  window.addEventListener("pointerup", event => lift(event, true), { passive: true });
  window.addEventListener("pointercancel", event => lift(event, false), { passive: true });
  window.addEventListener("blur", () => lift(null, false));
  window.addEventListener("resize", measure);

  function apply() {
    for (const { attribute, value, local, media } of Object.values(appearance)) {
      if (local || media?.matches) root.dataset[attribute] = value;
      else delete root.dataset[attribute];
    }
    if (reduced()) snap();
  }

  for (const { media } of Object.values(appearance)) {
    if (typeof media?.addEventListener === "function") media.addEventListener("change", apply);
    else media?.addListener?.(apply);
  }
  apply();

  return {
    mount, reduced,
    get(key) { return appearance[key].local; },
    set(key, enabled) {
      appearance[key].local = enabled;
      try { localStorage.setItem("form-atlas." + key, String(enabled)); }
      catch (_) { /* 当前页面仍应用设置。 */ }
      apply();
    }
  };
})();
