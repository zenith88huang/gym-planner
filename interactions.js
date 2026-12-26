// ============================================================
// interactions.js - 左滑删除 / 长按拖拽 / 面板滑动 / 部位切换 / 尽头堆叠
// 说明：列表元素会被复用，所有 attach 函数都做幂等处理，避免监听器重复叠加
// ============================================================

let lastTouchAt = 0;

function lockGesture(container, who) {
  if (container.__gesture && container.__gesture !== who) return false;
  container.__gesture = who;
  return true;
}
function unlockGesture(container, who) {
  if (container.__gesture === who) container.__gesture = null;
}

// 吞掉下一次点击（拖拽/滑动结束后浏览器会补发 click）
function swallowNextClick(el) {
  function clear() {
    el.removeEventListener("click", blocker, true);
    el.removeEventListener("pointerdown", clear, true);
    el.removeEventListener("touchstart", clear, true);
  }
  const blocker = ev => { clear(); ev.stopPropagation(); ev.preventDefault(); };
  el.addEventListener("click", blocker, { capture: true, once: true });
  // 新的一次按下是独立操作，不能吞掉用户紧接着点的图标。
  el.addEventListener("pointerdown", clear, {capture:true, once:true});
  el.addEventListener("touchstart", clear, {capture:true, once:true, passive:true});
  setTimeout(clear, 160);
}

// ============================================================
// 左滑出现删除按钮
// ============================================================
function attachSwipeDelete(container, opts) {
  container.__swipeOpts = opts;
  if (container.__swipeAttached) return;
  container.__swipeAttached = true;
  // 只露到删除按钮完全可见：按钮宽 58 + 右边距 6 = 64px；不再多滑一截。
  const OPEN_X = -64;

  function reveal(wrap, shown, interactive) {
    wrap.classList.toggle("swipe-revealed", shown);
    wrap.querySelectorAll(".ex-delete, .log-export").forEach(button => {
      button.tabIndex = interactive ? 0 : -1;
      button.setAttribute("aria-hidden", String(!interactive));
    });
  }

  function closeWrap(wrap) {
    wrap.__open = false;
    reveal(wrap, false, false);
    const content = wrap.querySelector(container.__swipeOpts.contentSelector);
    content.style.transition = "margin-inline-end .22s var(--ease-out)";
    content.style.removeProperty("--swipe-space");
  }

  container.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" || Date.now() - lastTouchAt < 800) return;
    start(e.clientX, e.clientY, e.target);
  });

  container.addEventListener("touchstart", e => {
    if (e.touches.length !== 1) return;
    lastTouchAt = Date.now();
    start(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });

  function start(sx, sy, target) {
    const o = container.__swipeOpts;
    const wrap = target.closest && target.closest(o.wrapSelector);
    if (!wrap || !container.contains(wrap)) return;
    if (target.closest(".ex-delete, .log-export")) return;

    const content = wrap.querySelector(o.contentSelector);
    const baseX = wrap.__open ? OPEN_X : 0;
    let curX = baseX, decided = false, locked = false, moved = false, activated = false;

    function onMove(x, y) {
      if (container.__gesture === "drag") { cleanup(); return; }
      const dx = x - sx, dy = y - sy;
      if (!decided) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          // 关闭态右滑没有意义，交还给页面；左滑/已打开态才进入左滑交互
          if (!wrap.__open && dx > 0) { cleanup(); return; }
          if (!lockGesture(container, "swipe")) { cleanup(); return; }
          locked = true;
          decided = true;
          // v5.3：文本只做两个状态——手势一确定就切到“已让出删除位”的状态并平滑过渡，
          // 不再跟随手指逐像素 reflow，也不会在按钮完全露出后继续多滑。
          if (!wrap.__open) {
            content.style.transition = "margin-inline-end .22s var(--ease-out)";
            content.style.setProperty("--swipe-space", (-OPEN_X) + "px");
            reveal(wrap, true, false);
          }
          activated = true;
        } else if (Math.abs(dy) > 12) {
          cleanup();
          return;
        } else return;
      }
      moved = true;
      wrap.__moved = true;
      curX = Math.max(OPEN_X, Math.min(0, baseX + dx));
    }

    function end() {
      cleanup();
      if (!decided || !activated) return;
      content.style.transition = "margin-inline-end .22s var(--ease-out)";
      const open = curX < OPEN_X / 2;
      wrap.__open = open;
      reveal(wrap, open, open);
      content.style.setProperty("--swipe-space", (open ? -OPEN_X : 0) + "px");
      if (moved) swallowNextClick(container);
      if (open) {
        haptic("toggle");
        container.querySelectorAll(o.wrapSelector).forEach(w => {
          if (w !== wrap && w.__open) closeWrap(w);
        });
      }
      if (moved) setTimeout(() => { wrap.__moved = false; }, 80);
    }

    function onPointerMove(ev) { if (ev.pointerType === "touch") return; onMove(ev.clientX, ev.clientY); }
    function onTouchMove(ev) {
      if (ev.touches.length !== 1) { onCancel(); return; }
      onMove(ev.touches[0].clientX, ev.touches[0].clientY);
      if (locked && o.onExport && ev.cancelable) ev.preventDefault();
    }
    function onUp() { end(); }
    function onCancel() {
      cleanup();
      if (!activated) return;
      closeWrap(wrap);
      wrap.__moved = false;
      swallowNextClick(container);
    }

    function cleanup() {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onUp);
      window.removeEventListener("touchcancel", onCancel);
      if (locked) { locked = false; unlockGesture(container, "swipe"); }
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("touchmove", onTouchMove, { passive: !o.onExport });
    window.addEventListener("touchend", onUp);
    window.addEventListener("touchcancel", onCancel);
  }

  // 只分发按钮本身的操作，收回时两者都立即失效。
  container.addEventListener("click", e => {
    const btn = e.target.closest(".ex-delete, .log-export");
    if (!btn || btn.getAttribute("aria-hidden") !== "false") return;
    const wrap = btn.closest(container.__swipeOpts.wrapSelector);
    if (wrap?.__open) {
      e.stopPropagation();
      closeWrap(wrap);
      if (btn.classList.contains("log-export")) {
        const opener = wrap.querySelector(".lc-open");
        if (opener) opener.focus({preventScroll: true});
        container.__swipeOpts.onExport?.(wrap.dataset.id);
      } else container.__swipeOpts.onDelete(wrap.dataset.id);
    }
  });

  // 点击空白收起
  container.addEventListener("click", e => {
    if (e.target.closest(container.__swipeOpts.wrapSelector)) return;
    container.querySelectorAll(container.__swipeOpts.wrapSelector).forEach(w => {
      if (w.__open) closeWrap(w);
    });
  });
}

// ============================================================
// 长按拖拽排序（触屏用 touch 事件并阻止滚动，鼠标用 mouse 事件）
// ============================================================
function attachDragSort(container, opts) {
  container.__dragOpts = opts;
  if (container.__dragAttached) return;
  container.__dragAttached = true;

  let pending = null;
  let drag = null;

  function o() { return container.__dragOpts; }

  function beginDrag(item, y) {
    const opt = o();
    if (!opt.enabled) { opt.onDisabled && opt.onDisabled(); return; }
    if (container.__gesture === "swipe") return;
    if (opt.onBeforeDrag) opt.onBeforeDrag(item);   // 收起展开区等，必须在量高度之前
    const items = Array.from(container.querySelectorAll(opt.itemSelector));
    const idx = items.indexOf(item);
    if (idx < 0) return;
    container.__gesture = "drag";
    const rects = items.map(it => it.getBoundingClientRect());
    haptic("drag");
    item.classList.add("dragging");
    item.style.transition = "none";
    items.forEach((it, i) => { if (i !== idx) it.style.transition = "transform .32s var(--spring)"; });
    drag = { item, items, rects, idx, curIdx: idx, startY: y, step: rects[idx].height + 14 };
  }

  function moveDrag(y) {
    if (!drag) return;
    drag.item.style.transform = "translateY(" + (y - drag.startY) + "px) scale(1.03)";
    let target = drag.idx;
    for (let i = 0; i < drag.rects.length; i++) {
      const mid = drag.rects[i].top + drag.rects[i].height / 2;
      if (drag.idx < i && y > mid) target = i;
      if (drag.idx > i && y < mid && target === drag.idx) target = i;
    }
    if (target !== drag.curIdx) { drag.curIdx = target; haptic("switch"); }
    drag.items.forEach((it, i) => {
      if (i === drag.idx) return;
      let shift = 0;
      if (drag.idx < drag.curIdx && i > drag.idx && i <= drag.curIdx) shift = -drag.step;
      if (drag.idx > drag.curIdx && i < drag.idx && i >= drag.curIdx) shift = drag.step;
      it.style.transform = shift ? "translateY(" + shift + "px)" : "";
    });
  }

  function endDrag(commit) {
    if (!drag) return;
    const { items, idx, curIdx, item } = drag;
    item.classList.remove("dragging");
    item.style.transform = "";
    items.forEach(it => { it.style.transition = ""; it.style.transform = ""; });
    unlockGesture(container, "drag");
    drag = null;
    if (!commit) return;
    swallowNextClick(container);
    if (curIdx !== idx) {
      haptic("drop");
      const ids = items.map(it => it.dataset.id);
      const moved = ids.splice(idx, 1)[0];
      ids.splice(curIdx, 0, moved);
      o().onReorder(ids);
    }
  }

  function cancelPending() {
    if (pending) { clearTimeout(pending.timer); pending = null; }
  }

  // ---------- 触屏 ----------
  container.addEventListener("touchstart", e => {
    if (e.touches.length !== 1 || drag) return;
    lastTouchAt = Date.now();
    const t = e.touches[0];
    const item = e.target.closest(o().itemSelector);
    if (!item || !container.contains(item)) return;
    if (e.target.closest(o().ignoreSelector || "button, input, .no-drag")) return;
    const sy = t.clientY;
    pending = {
      item, sy,
      timer: setTimeout(() => {
        const p = pending;
        pending = null;
        if (p) beginDrag(p.item, p.sy);
      }, 340)
    };
  }, { passive: true });

  container.addEventListener("touchmove", e => {
    if (e.touches.length !== 1) return;
    const y = e.touches[0].clientY;
    if (drag) { e.preventDefault(); moveDrag(y); return; }
    if (pending && Math.abs(y - pending.sy) > 8) cancelPending();
  }, { passive: false });

  container.addEventListener("touchend", () => {
    cancelPending();
    if (drag) endDrag(true);
  });
  container.addEventListener("touchcancel", () => {
    cancelPending();
    if (drag) endDrag(false);
  });

  // ---------- 鼠标 ----------
  container.addEventListener("mousedown", e => {
    if (e.button !== 0 || Date.now() - lastTouchAt < 800) return;
    const item = e.target.closest(o().itemSelector);
    if (!item || !container.contains(item)) return;
    if (e.target.closest(o().ignoreSelector || "button, input, .no-drag")) return;
    const sy = e.clientY;
    pending = {
      item, sy,
      timer: setTimeout(() => {
        const p = pending;
        pending = null;
        if (p) beginDrag(p.item, p.sy);
      }, 340)
    };
    const onMove = ev => {
      if (drag) { moveDrag(ev.clientY); return; }
      if (pending && Math.abs(ev.clientY - pending.sy) > 8) cancelPending();
    };
    const onUp = () => {
      cancelPending();
      if (drag) endDrag(true);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });
}

// ============================================================
// 横向滑动基类（触屏 + 鼠标）
// ============================================================
function bindHorizontal(el, cfg) {
  let state = null;

  function start(x, y, target) {
    if (cfg.ignore && cfg.ignore(target)) return;
    state = { x0: x, y0: y, decided: false, dx: 0 };
  }
  function move(x, y) {
    if (!state) return false;
    const dx = x - state.x0, dy = y - state.y0;
    if (!state.decided) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) state.decided = true;
      else if (Math.abs(dy) > 14) { state = null; return false; }
      else return false;
    }
    state.dx = dx;
    cfg.onMove && cfg.onMove(dx);
    return true;
  }
  function end() {
    if (!state) return;
    if (state.decided) cfg.onEnd && cfg.onEnd(state.dx);
    state = null;
  }

  el.addEventListener("touchstart", e => {
    if (e.touches.length !== 1) return;
    lastTouchAt = Date.now();
    start(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });

  el.addEventListener("touchmove", e => {
    if (!state || e.touches.length !== 1) return;
    if (move(e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault();
  }, { passive: false });

  el.addEventListener("touchend", end);
  el.addEventListener("touchcancel", end);

  el.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" || Date.now() - lastTouchAt < 800) return;
    start(e.clientX, e.clientY, e.target);
  });
  window.addEventListener("pointermove", e => {
    if (e.pointerType === "touch") return;
    move(e.clientX, e.clientY);
  });
  window.addEventListener("pointerup", e => {
    if (e.pointerType === "touch") return;
    end();
  });
}

// ============================================================
// 次数卡 ↔ 组内休息卡 横向滑动（也可点右侧小箭头切换）
// ============================================================
function attachRepSwipe(container, track, hint) {
  if (container.__repSwipeApi) return;
  const api = { open: false };

  function apply(anim) {
    const max = container.offsetWidth;
    track.style.transition = anim ? "transform .42s var(--spring)" : "none";
    track.style.transform = "translateX(" + (api.open ? -max : 0) + "px)";
    if (hint) {
      hint.style.opacity = api.open ? "0" : "1";
      hint.style.pointerEvents = api.open ? "none" : "auto";
    }
  }

  api.toggle = () => {
    api.open = !api.open;
    haptic("toggle");
    apply(true);
  };
  api.close = () => { if (api.open) { api.open = false; apply(true); } };

  container.__repSwipeApi = api;

  bindHorizontal(container, {
    ignore: target => !!(target.closest("input")),
    onMove: dx => {
      const max = container.offsetWidth;
      const base = api.open ? -max : 0;
      const x = Math.max(-max, Math.min(0, base + dx));
      track.style.transition = "none";
      track.style.transform = "translateX(" + x + "px)";
      if (hint) hint.style.opacity = String(Math.max(0, 1 - Math.abs(x) / max * 2));
    },
    onEnd: dx => {
      const max = container.offsetWidth;
      const base = api.open ? -max : 0;
      const x = base + dx;
      const wantOpen = x < -max / 2;
      if (wantOpen !== api.open) haptic("toggle");
      api.open = wantOpen;
      apply(true);
      if (Math.abs(dx) > 12) swallowNextClick(container);
    }
  });

  if (hint) hint.addEventListener("click", () => api.toggle());

  window.addEventListener("resize", () => apply(false));
  apply(false);
}

// ============================================================
// 主界面空白处左右滑动切换部位
// ============================================================
function attachPartSwipe(list, onSwitch) {
  list.__partSwipeCb = onSwitch;
  if (list.__partSwipeAttached) return;
  list.__partSwipeAttached = true;

  bindHorizontal(list, {
    ignore: target => {
      const opts = list.__swipeOpts;
      if (opts && target.closest(opts.wrapSelector)) return true; // 卡片上的横向手势归左滑删除
      return !!(target.closest("input, button"));
    },
    onMove: () => {},
    onEnd: dx => {
      if (Math.abs(dx) < 55) return;
      haptic("select");
      list.__partSwipeCb(dx < 0 ? 1 : -1);
    }
  });
}

// ============================================================
// 滚动尽头堆叠 / 挤压效果（仅在卡片真的被滚到边缘时才生效）
// ============================================================
function attachEdgeStack(list) {
  let ticking = false;

  function update() {
    ticking = false;
    const cRect = list.getBoundingClientRect();
    const EDGE = 76;
    const maxScroll = list.scrollHeight - list.clientHeight;
    const st = list.scrollTop;
    // v5.4：堆叠压暗只在深色主题保留；浅色主题压暗会变成突兀的黑边，改为极轻的透明度层叠。
    const darkTheme = document.documentElement.dataset.atlasMode === "dark";

    list.querySelectorAll(".stack-card").forEach(card => {
      if (card.classList.contains("dragging")) return;
      const r = card.getBoundingClientRect();
      if (r.height === 0) return;
      let p = 0, isTop = true;

      // 到顶/到底时用 24px 的渐隐窗口把效果连续收为 0；不再用 “st>2 / 距底>2” 的硬开关，
      // 否则卡片在刚到端点时会瞬间从缩小回弹到原尺寸（UF-07）。
      if (r.top < cRect.top + EDGE && r.bottom > cRect.top) {
        const pt = Math.min(1, (cRect.top + EDGE - r.top) / (EDGE + r.height * 0.5));
        p = pt * Math.min(1, st / 24);
        isTop = true;
      }
      if (r.bottom > cRect.bottom - EDGE && r.top < cRect.bottom) {
        const pbBase = Math.min(1, (r.bottom - (cRect.bottom - EDGE)) / (EDGE + r.height * 0.5));
        const pb = pbBase * Math.min(1, Math.max(0, maxScroll - st) / 24);
        if (pb > p) { p = pb; isTop = false; }
      }

      if (p > 0.02) {
        const scale = 1 - 0.14 * p;
        const ty = (isTop ? -14 : 14) * p;
        card.style.transformOrigin = isTop ? "center top" : "center bottom";
        card.style.transform = "translateY(" + ty + "px) scale(" + scale + ")";
        card.style.filter = darkTheme ? "brightness(" + (1 - 0.45 * p) + ")" : "";
        card.style.opacity = darkTheme ? "" : String(1 - 0.1 * p);
        card.style.zIndex = String(20 - Math.round(p * 10));
      } else {
        card.style.transform = "";
        card.style.filter = "";
        card.style.opacity = "";
        card.style.zIndex = "";
        card.style.transformOrigin = "";
      }
    });
  }

  if (!list.__edgeAttached) {
    list.__edgeAttached = true;
    list.addEventListener("scroll", () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
  }
  requestAnimationFrame(update);
}
