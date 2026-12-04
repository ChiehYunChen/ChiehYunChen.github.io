/* FUTURE THEME — interactive layer.
   - slowly drifting particle field, which can also assemble words
   - avatar: tilts toward the cursor, "denoises" like a diffusion model on hover,
     and on click sends particles out to spell a word
   - typing tagline, news timeline, scroll reveal
   Loaded with `defer` from _includes/head/custom.html. No dependencies. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
  var COLORS = ["#2563eb", "#60a5fa", "#93c5fd"];
  var mouse = { x: -9999, y: -9999, active: false };

  window.addEventListener("pointermove", function (e) {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true;
  }, { passive: true });
  document.addEventListener("pointerleave", function () { mouse.active = false; });

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  /* ---------- 1. Particle field ---------- */
  var field = { spell: function () {} };

  function initField() {
    var canvas = document.createElement("canvas");
    canvas.id = "fx-bg";
    canvas.setAttribute("aria-hidden", "true");
    document.body.insertBefore(canvas, document.body.firstChild);
    var ctx = canvas.getContext("2d");
    // words are drawn on a second canvas above the content, so they read clearly
    var top = document.createElement("canvas");
    top.id = "fx-top";
    top.setAttribute("aria-hidden", "true");
    document.body.appendChild(top);
    var tctx = top.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W, H, pts = [];
    var word = null; // active word formation: { parts: [...], t0 }

    function resize() {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      top.width = W * dpr; top.height = H * dpr;
      tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(100, (W * H) / 15000));
      pts = [];
      for (var i = 0; i < n; i++) {
        pts.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: reduceMotion ? 0 : (Math.random() - 0.5) * 0.35,
          vy: reduceMotion ? 0 : (Math.random() - 0.5) * 0.35,
          r: Math.random() * 1.5 + 0.6,
          c: COLORS[i % COLORS.length]
        });
      }
    }

    // Sample the pixels of `text` to get target points for the particles.
    function targetsFor(text, cx, cy) {
      var size = Math.min(W * 0.2, 200);
      var off = document.createElement("canvas");
      off.width = W; off.height = H;
      var o = off.getContext("2d");
      o.fillStyle = "#000";
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.font = "700 " + size + "px 'Space Grotesk', -apple-system, sans-serif";
      o.fillText(text, cx, cy);
      var data = o.getImageData(0, 0, W, H).data;
      var gap = Math.max(4, Math.round(size / 34));
      var out = [];
      for (var y = 0; y < H; y += gap) {
        for (var x = 0; x < W; x += gap) {
          if (data[(y * W + x) * 4 + 3] > 128) out.push({ x: x, y: y });
        }
      }
      for (var i = out.length - 1; i > 0; i--) { // shuffle so particles cross paths
        var j = Math.floor(Math.random() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t;
      }
      return out.slice(0, 1400);
    }

    field.spell = function (text, fromX, fromY) {
      var content = document.querySelector(".page__content, .archive");
      var r = content ? content.getBoundingClientRect() : { left: 0, width: W };
      var cx = Math.max(160, Math.min(W - 160, r.left + r.width / 2));
      var cy = H * 0.45;
      var targets = targetsFor(text, cx, cy);
      word = {
        cx: cx, cy: cy, size: Math.min(W * 0.2, 200), len: text.length,
        t0: performance.now(),
        parts: targets.map(function (t, i) {
          return {
            sx: fromX + (Math.random() - 0.5) * 30, sy: fromY + (Math.random() - 0.5) * 30,
            tx: t.x, ty: t.y, x: fromX, y: fromY,
            delay: Math.random() * 260,
            dx: (Math.random() - 0.5) * 6, dy: (Math.random() - 0.5) * 6 - 1.5,
            c: COLORS[i % COLORS.length]
          };
        })
      };
    };

    function drawWord(now) {
      var FLY = 1000, HOLD = 1500, OUT = 1000;
      var t = performance.now() - word.t0;
      tctx.clearRect(0, 0, W, H);
      if (t > FLY + HOLD + OUT + 300) { word = null; return; }
      // soft white halo behind the word so it reads over the page text
      var presence = t < FLY ? easeOutCubic(t / FLY) : t < FLY + HOLD ? 1 : Math.max(0, 1 - (t - FLY - HOLD) / OUT);
      var rx = Math.max(word.size * 0.55 * word.len, word.size) * 0.75, ry = word.size * 0.85;
      tctx.save();
      tctx.translate(word.cx, word.cy);
      tctx.scale(rx / ry, 1);
      var g = tctx.createRadialGradient(0, 0, 0, 0, 0, ry);
      g.addColorStop(0, "rgba(255,255,255," + (0.92 * presence).toFixed(3) + ")");
      g.addColorStop(0.65, "rgba(255,255,255," + (0.8 * presence).toFixed(3) + ")");
      g.addColorStop(1, "rgba(255,255,255,0)");
      tctx.fillStyle = g;
      tctx.beginPath(); tctx.arc(0, 0, ry, 0, Math.PI * 2); tctx.fill();
      tctx.restore();
      for (var i = 0; i < word.parts.length; i++) {
        var p = word.parts[i], a = 1, lt = t - p.delay;
        if (lt < 0) continue;
        if (lt < FLY) {
          var k = easeInOutCubic(lt / FLY);
          // curve the path a little so it feels alive
          var bend = Math.sin(k * Math.PI) * 60;
          p.x = p.sx + (p.tx - p.sx) * k + bend * (p.dx / 6);
          p.y = p.sy + (p.ty - p.sy) * k + bend * (p.dy / 6);
        } else if (lt < FLY + HOLD) {
          var wob = (lt - FLY) / 400;
          p.x = p.tx + Math.sin(wob + i) * 0.6;
          p.y = p.ty + Math.cos(wob + i * 1.3) * 0.6;
          if (mouse.active) { // the cursor pushes letters aside
            var mx = p.x - mouse.x, my = p.y - mouse.y, d2 = mx * mx + my * my;
            if (d2 < 3600) { var d = Math.sqrt(d2) || 1, f = (60 - d) / 60 * 18; p.x += mx / d * f; p.y += my / d * f; }
          }
        } else {
          var o = (lt - FLY - HOLD) / OUT;
          p.x += p.dx * 1.4; p.y += p.dy * 1.4; p.dy += 0.04;
          a = Math.max(0, 1 - o);
        }
        tctx.globalAlpha = a;
        tctx.fillStyle = p.c;
        tctx.beginPath(); tctx.arc(p.x, p.y, 1.9, 0, Math.PI * 2); tctx.fill();
      }
      tctx.globalAlpha = 1;
    }

    function draw(now) {
      ctx.clearRect(0, 0, W, H);
      var LINK = 120;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        p.x += p.vx; p.y += p.vy;
        if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
        if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10;

        for (var j = i + 1; j < pts.length; j++) {
          var q = pts[j], ex = p.x - q.x, ey = p.y - q.y, e2 = ex * ex + ey * ey;
          if (e2 < LINK * LINK) {
            ctx.strokeStyle = "rgba(37,99,235," + (0.12 * (1 - Math.sqrt(e2) / LINK)).toFixed(3) + ")";
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
        }
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (word) drawWord(now);
    }

    var running = true;
    function loop(now) { if (running) draw(now || performance.now()); requestAnimationFrame(loop); }
    document.addEventListener("visibilitychange", function () { running = !document.hidden; });
    window.addEventListener("resize", resize);
    resize();
    requestAnimationFrame(loop);
  }

  /* ---------- 2. Avatar ---------- */
  function burst(x, y) {
    for (var i = 0; i < 18; i++) {
      var el = document.createElement("span");
      el.className = "fx-particle";
      el.style.background = COLORS[i % COLORS.length];
      el.style.left = x + "px"; el.style.top = y + "px";
      document.body.appendChild(el);
      var a = Math.random() * Math.PI * 2, dist = 40 + Math.random() * 70;
      var anim = el.animate([
        { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
        { transform: "translate(calc(-50% + " + Math.cos(a) * dist + "px), calc(-50% + " + Math.sin(a) * dist + "px)) scale(0)", opacity: 0 }
      ], { duration: 600 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.3,1)" });
      anim.onfinish = (function (n) { return function () { n.remove(); }; })(el);
    }
  }

  // Hover: the photo is pushed to noise, then "sampled" back step by step,
  // x_t = sqrt(a_t) * x_0 + sqrt(1 - a_t) * eps, with a cosine schedule.
  function makeDiffusion(img, inner) {
    var N = 120, STEPS = 50;
    var cv = document.createElement("canvas");
    cv.width = N; cv.height = N;
    cv.className = "fx-diffuse";
    cv.setAttribute("aria-hidden", "true");
    inner.appendChild(cv);
    var label = document.createElement("div");
    label.className = "fx-step";
    label.setAttribute("aria-hidden", "true");
    inner.parentNode.appendChild(label);

    var ctx = cv.getContext("2d");
    var src = null, out = ctx.createImageData(N, N), eps = new Float32Array(N * N * 3);
    var busy = false;

    function load() {
      try {
        var o = document.createElement("canvas"); o.width = N; o.height = N;
        var oc = o.getContext("2d");
        var s = Math.min(img.naturalWidth, img.naturalHeight);
        oc.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, N, N);
        src = oc.getImageData(0, 0, N, N).data;
      } catch (e) { src = null; }
    }
    if (img.complete && img.naturalWidth) load(); else img.addEventListener("load", load);

    function gauss() {
      var u = 1 - Math.random(), v = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    var S = 0.008, C0 = Math.cos(S / (1 + S) * Math.PI / 2);
    function alphaBar(t) { // t in [0,1]: 0 = clean, 1 = pure noise
      var f = Math.cos(((t + S) / (1 + S)) * Math.PI / 2) / C0;
      return Math.max(0.0005, f * f);
    }
    function render(t) {
      var ab = alphaBar(t), a = Math.sqrt(ab), b = Math.sqrt(1 - ab), d = out.data;
      for (var i = 0, k = 0; i < N * N; i++) {
        for (var c = 0; c < 3; c++, k++) {
          var x0 = src[i * 4 + c] / 127.5 - 1;
          var v = (a * x0 + b * eps[k] + 1) * 127.5;
          d[i * 4 + c] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
        d[i * 4 + 3] = 255;
      }
      ctx.putImageData(out, 0, 0);
    }

    return function run() {
      if (busy || !src) return;
      busy = true;
      for (var i = 0; i < eps.length; i++) eps[i] = gauss();
      cv.classList.add("fx-on");
      label.classList.add("fx-on");
      var NOISE = 380, SAMPLE = 1500, t0 = performance.now();
      (function frame(now) {
        var t = performance.now() - t0;
        if (t < NOISE) {
          var f = easeOutCubic(t / NOISE);
          label.textContent = "adding noise… t=" + Math.round(f * 1000);
          render(f);
        } else if (t < NOISE + SAMPLE) {
          var step = Math.min(STEPS, Math.floor(((t - NOISE) / SAMPLE) * STEPS) + 1);
          label.textContent = "denoising · step " + step + "/" + STEPS;
          render(1 - step / STEPS);
        } else {
          render(0);
          label.textContent = "✓ sampled";
          cv.classList.remove("fx-on");
          setTimeout(function () { label.classList.remove("fx-on"); busy = false; }, 700);
          return;
        }
        requestAnimationFrame(frame);
      })(t0);
    };
  }

  function initAvatar() {
    var img = document.querySelector(".author__avatar img");
    if (!img) return;
    var wrap = document.createElement("div");
    wrap.className = "fx-avatar";
    wrap.setAttribute("role", "button");
    wrap.setAttribute("tabindex", "0");
    wrap.setAttribute("aria-label", "Avatar: hover to denoise, click to spell a word with particles");
    var inner = document.createElement("div");
    inner.className = "fx-avatar-inner";
    img.parentNode.insertBefore(wrap, img);
    inner.appendChild(img);
    wrap.appendChild(inner);
    var glare = document.createElement("div"); glare.className = "fx-glare";
    inner.appendChild(glare);
    var diffuse = makeDiffusion(img, inner);

    var content = document.querySelector(".author__content");
    var hud = document.createElement("div");
    hud.className = "fx-hud";
    hud.innerHTML =
      "<dl>" +
      "<dt>ID</dt><dd>Chieh-Yun Chen</dd>" +
      "<dt>ROLE</dt><dd>Ph.D. @ Georgia Tech<br>Research Intern @ NVIDIA Cosmos</dd>" +
      "<dt>FOCUS</dt><dd>GenAI · Agents · World Models</dd>" +
      "<dt>STATUS</dt><dd><span style=\"color:#22c55e\">●</span> online</dd>" +
      "</dl>";
    if (content) content.appendChild(hud);

    // The avatar turns toward the cursor anywhere on the page; stronger when hovered.
    function tilt() {
      if (mouse.active) {
        var r = wrap.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var dx = (mouse.x - cx) / Math.max(window.innerWidth, 1);
        var dy = (mouse.y - cy) / Math.max(window.innerHeight, 1);
        var hover = mouse.x > r.left && mouse.x < r.right && mouse.y > r.top && mouse.y < r.bottom;
        var k = hover ? 36 : 18;
        inner.style.transform = "rotateY(" + (dx * k).toFixed(2) + "deg) rotateX(" + (-dy * k).toFixed(2) + "deg)" + (hover ? " scale(1.04)" : "");
        if (hover) {
          inner.style.setProperty("--gx", ((mouse.x - r.left) / r.width * 100).toFixed(1) + "%");
          inner.style.setProperty("--gy", ((mouse.y - r.top) / r.height * 100).toFixed(1) + "%");
        }
      }
      requestAnimationFrame(tilt);
    }
    if (finePointer) requestAnimationFrame(tilt);

    wrap.addEventListener("pointerenter", diffuse);
    wrap.addEventListener("focus", diffuse);

    var words = ["Hi!", "CY", "GenAI", "Cosmos"], wi = 0;
    function activate(e) {
      var r = wrap.getBoundingClientRect();
      var x = e && e.clientX ? e.clientX : r.left + r.width / 2;
      var y = e && e.clientY ? e.clientY : r.top + r.height / 2;
      burst(x, y);
      field.spell(words[wi], r.left + r.width / 2, r.top + r.height / 2);
      wi = (wi + 1) % words.length;
      hud.classList.add("fx-open");
    }
    wrap.addEventListener("click", activate);
    wrap.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); }
    });
  }

  /* ---------- 3. Typing tagline on the home page ---------- */
  function initTagline() {
    var news = document.querySelector('.page__content h3[id^="recent-news"]');
    if (!news) return;
    var first = document.querySelector(".page__content > p");
    if (!first) return;
    var line = document.createElement("div");
    line.className = "fx-tagline";
    line.setAttribute("aria-hidden", "true");
    line.innerHTML = "~/research $ building <span class=\"fx-typed\"></span><span class=\"fx-caret\"></span>";
    first.parentNode.insertBefore(line, first);
    var out = line.querySelector(".fx-typed");
    var words = ["generative models", "multi-agent systems", "world models for physical AI", "user-centric AI"];
    if (reduceMotion) { out.textContent = words.join(" · "); return; }
    var wi = 0, ci = 0, del = false;
    (function step() {
      var w = words[wi];
      ci += del ? -1 : 1;
      out.textContent = w.slice(0, ci);
      var t = del ? 35 : 70;
      if (!del && ci === w.length) { del = true; t = 1600; }
      else if (del && ci === 0) { del = false; wi = (wi + 1) % words.length; t = 350; }
      setTimeout(step, t);
    })();
  }

  /* ---------- 4. News timeline + scroll reveal ---------- */
  function initTimeline() {
    var news = document.querySelector('.page__content h3[id^="recent-news"]');
    var ul = news && news.nextElementSibling;
    if (!ul || ul.tagName !== "UL") return;
    ul.classList.add("fx-timeline");
    Array.prototype.forEach.call(ul.children, function (li) {
      var node = li.firstChild;
      if (node && node.nodeType === 3) {
        var m = node.nodeValue.match(/^\s*(\[[^\]]+\])\s*/);
        if (m) {
          var span = document.createElement("span");
          span.className = "fx-date";
          span.textContent = m[1];
          node.nodeValue = node.nodeValue.slice(m[0].length);
          li.insertBefore(span, node);
        }
      }
    });
  }

  function initReveal() {
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    var els = document.querySelectorAll(".page__content table, .archive table, .fx-timeline > li");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("fx-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    Array.prototype.forEach.call(els, function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight) return; // already on screen: leave visible
      el.classList.add("fx-reveal");
      io.observe(el);
    });
  }

  /* ---------- 5. Sponsors carousel ---------- */
  // Duplicates the logos once so the strip can loop seamlessly (CSS moves it by -50%).
  // It runs even with reduced motion on (the owner asked for it); hovering pauses it.
  function initSponsors() {
    var box = document.querySelector(".fx-sponsors");
    if (!box || box.querySelector(".fx-sponsors-track")) return;
    var track = document.createElement("div");
    track.className = "fx-sponsors-track";
    var items = Array.prototype.slice.call(box.children);
    items.forEach(function (el) { track.appendChild(el); });
    items.forEach(function (el) {
      var c = el.cloneNode(true);
      c.setAttribute("aria-hidden", "true");
      c.setAttribute("tabindex", "-1");
      track.appendChild(c);
    });
    box.appendChild(track);
  }

  function start() {
    initSponsors();
    initField();
    initAvatar();
    initTagline();
    initTimeline();
    initReveal();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
