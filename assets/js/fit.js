/* ============================================================
   全站自适应 · 运行时
   ------------------------------------------------------------
   暴露 window.Fit
     Fit.vp()                     视口尺寸（visualViewport 优先）
     Fit.init(selector?)          测量可用高度并写入 --fit-h
     Fit.stage(el, opt)           等比缩放 / 竖屏旋转一个舞台
     Fit.point(e, el, rot, W, H)  屏幕坐标 -> 游戏逻辑坐标
   不依赖 common.js，A/B 两类页面都可单独引入。
   ============================================================ */

(function (global) {
  "use strict";

  var doc = global.document;

  function vp() {
    var v = global.visualViewport;
    return {
      w: Math.round((v && v.width) || global.innerWidth),
      h: Math.round((v && v.height) || global.innerHeight)
    };
  }

  function px(el, prop) {
    var s = global.getComputedStyle(el);
    var n = parseFloat(s[prop]);
    return isNaN(n) ? 0 : n;
  }

  function debounce(fn, wait) {
    var t = null;
    return function () {
      var args = arguments;
      var self = this;
      global.clearTimeout(t);
      t = global.setTimeout(function () {
        fn.apply(self, args);
      }, wait || 80);
    };
  }

  var SELECTORS = [".stage", ".ms-stage", ".whack-board", ".tetris-board-wrap"];

  function findTarget(selector) {
    if (selector) return doc.querySelector(selector);
    for (var i = 0; i < SELECTORS.length; i++) {
      var el = doc.querySelector(SELECTORS[i]);
      if (el) return el;
    }
    return null;
  }

  /* 精确测量：视口高 - 舞台顶部 - 舞台下方真实内容（逐层向上，含 flex gap / 页脚） */
  function measure(target) {
    if (!target) return;
    var v = vp();
    var rect = target.getBoundingClientRect();
    var top = Math.max(0, rect.top);

    var shell = target.closest(".game-shell") || target.parentElement;
    var below = 0;

    if (shell) {
      /* 1) 逐层向上：每层只取「父容器底部 - 本元素底部」，
            行布局里并排的侧栏高度为 0，列布局里堆叠的侧栏会被计入 */
      var el = target;
      var guard = 0;
      while (el && el.parentElement && el.parentElement !== shell && guard++ < 12) {
        var p = el.parentElement;
        below += Math.max(
          0,
          p.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom
        );
        el = p;
      }

      /* 2) 再把它在 shell 内的后续兄弟（含 flex gap）与底部内边距算上 */
      var cs = global.getComputedStyle(shell);
      var gap = parseFloat(cs.rowGap);
      if (isNaN(gap)) gap = parseFloat(cs.gap);
      if (isNaN(gap)) gap = 0;

      var n = el;
      while (n && (n = n.nextElementSibling)) {
        var ns = global.getComputedStyle(n);
        if (ns.display === "none" || ns.position === "absolute" || ns.position === "fixed") continue;
        below += n.offsetHeight + gap;
      }
      below += parseFloat(cs.paddingBottom) || 0;
    }

    var foot = doc.querySelector(".page-foot");
    if (foot && foot.offsetHeight) {
      var fr = foot.getBoundingClientRect();
      below += fr.height;
      if (shell) below += Math.max(0, fr.top - shell.getBoundingClientRect().bottom);
    }

    var avail = Math.max(120, Math.round(v.h - top - below - 6));
    doc.documentElement.style.setProperty("--fit-h", avail + "px");
    if (Math.abs(avail - lastAvail) > 1) {
      lastAvail = avail;
      try {
        doc.dispatchEvent(new CustomEvent("fit:resize", { detail: { h: avail } }));
      } catch (e) {}
    }
  }

  /* ---------------- 等比缩放 / 旋转 ---------------- */

  function stage(el, opt) {
    if (!el) return null;
    opt = opt || {};
    var cfg = {
      w: opt.w || 480,
      h: opt.h || 270,
      rotate: opt.rotate || "never", // never | auto | fill
      dir: opt.dir === -1 ? -1 : 1,
      maxW: opt.maxW || 0,           // 0 = 不限制
      reserveV: opt.reserveV || 0,
      absolute: opt.absolute !== false
    };

    var api = { rot: 0, W: cfg.w, H: cfg.h, relayout: relayout, point: pointFn };

    function compute() {
      var v = vp();
      var portrait = v.h > v.w * 1.04;
      var rot = cfg.rotate === "never" ? 0
        : cfg.rotate === "fill" ? (portrait ? cfg.dir : 0)
        : (portrait && cfg.w > cfg.h ? cfg.dir : 0);

      var W, H, s;
      if (cfg.rotate === "fill") {
        /* 全屏游戏：逻辑尺寸就是铺满后的像素尺寸，旋转后宽高互换 */
        W = rot ? v.h : v.w;
        H = rot ? v.w : v.h;
        el.style.width = W + "px";
        el.style.height = H + "px";
      } else {
        var dw = rot ? cfg.h : cfg.w;
        var dh = rot ? cfg.w : cfg.h;
        s = Math.min(v.w / dw, (v.h - cfg.reserveV) / dh);
        if (cfg.maxW) s = Math.min(s, cfg.maxW / dw);
        s = Math.max(s, 0.02);
        W = Math.max(1, Math.round(dw * s));
        H = Math.max(1, Math.round(dh * s));
        /* 写回元素自身（未旋转）坐标系下的尺寸 */
        el.style.width = (rot ? H : W) + "px";
        el.style.height = (rot ? W : H) + "px";
      }

      if (rot) {
        el.style.transform = "translate(-50%,-50%) rotate(" + rot * 90 + "deg)";
        el.style.transformOrigin = "center center";
        el.setAttribute("data-fit-rot", String(rot));
      } else {
        el.style.transform = "";
        el.removeAttribute("data-fit-rot");
      }
      el.setAttribute("data-fit", "1");

      api.rot = rot;
      api.W = W;
      api.H = H;
      return api;
    }

    function relayout() {
      return compute();
    }

    function pointFn(e) {
      return point(e, el, api.rot, api.W, api.H);
    }

    compute();
    return api;
  }

  /* 屏幕坐标 -> 逻辑坐标（rot = -1/0/1） */
  function point(e, el, rot, W, H) {
    rot = rot || 0;
    var r = el.getBoundingClientRect();
    var cw = el.offsetWidth || 1;
    var ch = el.offsetHeight || 1;
    /* 90° 旋转后 AABB 的宽高互换，中心仍是旋转中心 */
    var cx = r.left + r.width / 2;
    var cy = r.top + r.height / 2;
    var dx = e.clientX - cx;
    var dy = e.clientY - cy;
    var lx = rot ? cw / 2 + rot * dy : cw / 2 + dx;
    var ly = rot ? ch / 2 - rot * dx : ch / 2 + dy;
    return {
      x: (lx / cw) * W,
      y: (ly / ch) * H
    };
  }

  /* ---------------- 自动测量与事件 ---------------- */

  var target = null;
  var last = { w: 0, h: 0 };
  var lastAvail = -1;

  function relayout() {
    var v = vp();
    if (v.w === last.w && v.h === last.h) return;
    last.w = v.w;
    last.h = v.h;
    measure(target);
  }

  var kick = debounce(relayout, 80);

  function burst() {
    relayout();
    global.setTimeout(relayout, 120);
    global.setTimeout(relayout, 380);
  }

  function bindEvents() {
    global.addEventListener("resize", kick);
    global.addEventListener("orientationchange", burst);
    if (global.visualViewport) {
      global.visualViewport.addEventListener("resize", kick);
      global.visualViewport.addEventListener("scroll", kick);
    }
    if (global.ResizeObserver) {
      try {
        new global.ResizeObserver(function () {
          measure(target);
        }).observe(doc.documentElement);
      } catch (e) {}
    }
    if (global.screen && global.screen.orientation && global.screen.orientation.addEventListener) {
      global.screen.orientation.addEventListener("change", burst);
    }
    global.setInterval(function () {
      if (doc.visibilityState === "visible") measure(target);
    }, 600);
  }

  function init(selector) {
    target = findTarget(selector);
    if (!target) return null;
    last = { w: 0, h: 0 };
    relayout();
    global.setTimeout(relayout, 60);
    return target;
  }

  global.Fit = {
    vp: vp,
    init: init,
    measure: function () {
      measure(target);
    },
    stage: stage,
    point: point
  };

  function boot() {
    if (findTarget()) {
      init();
      bindEvents();
    }
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
