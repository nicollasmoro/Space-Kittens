/* Introdução da história (8 quadros), logo depois da abertura do Moonkit Studio.
 * - Cada quadro fica uns 3,8 s na tela e passa sozinho; tocar avança para o próximo.
 * - O botão "Pular" (ou a tecla Esc) termina a introdução na hora.
 * - Nos Ajustes, "Introdução da história" desliga a introdução (S.story = false)
 *   e "Ver introdução" mostra de novo quando o jogador quiser.
 * - As imagens ficam em www/story/intro-1.webp até intro-8.webp (1600x900).
 * Uso: window.SKStory.enabled() diz se deve tocar ao abrir o jogo;
 *      window.SKStory.play() devolve uma promessa que termina quando a introdução some. */
(function () {
  var NIGHT = "#0b0d1a", N = 8, DUR = 3800;
  var TXT = {
    pt: [
      "Lúmen, a lua que brilha com luz própria.",
      "Uma noite, as estrelas começaram a sumir.",
      "O Devorador chegou. E alguém o guiava.",
      "Ele roubou a luz de Lúmen e virou a gravidade.",
      "A luz se espalhou pelo universo em faíscas.",
      "Os chefes guardam os maiores pedaços.",
      "Sem luz, Lúmen está caindo.",
      "Junte as faíscas. Traga a luz de volta."
    ],
    en: [
      "Lumen, the moon that shines with its own light.",
      "One night, the stars began to vanish.",
      "The Devourer arrived. And someone was guiding it.",
      "It stole Lumen's light and flipped gravity.",
      "The light scattered across the universe as sparks.",
      "The bosses guard the biggest pieces.",
      "Without its light, Lumen is falling.",
      "Collect the sparks. Bring the light back."
    ]
  };

  function settings() {
    try {
      var p = localStorage.getItem("sk_sandbox") === "1" ? "flipsbx_" : "flip_";
      return JSON.parse(localStorage.getItem(p + "settings") || "{}") || {};
    } catch (e) { return {}; }
  }
  function lang() { var o = settings(); if (o.lang) return o.lang === "en" ? "en" : "pt"; return /^pt/i.test(navigator.language || "pt") ? "pt" : "en"; }
  function enabled() { return settings().story !== false; }

  var imgs = [];
  function preload() {
    if (imgs.length) return;
    for (var i = 1; i <= N; i++) { var im = new Image(); im.decoding = "async"; im.src = "story/intro-" + i + ".webp"; imgs.push(im); }
  }
  // já começa a baixar enquanto a abertura do Moonkit toca
  if (enabled()) preload();

  var running = null;
  function play(opts) {
    opts = opts || {};
    if (running) return running;
    preload();
    var L = lang(), T = TXT[L], reduce = !!settings().reduce;
    running = new Promise(function (resolve) {
      var ov = document.createElement("div");
      ov.id = "skStory";
      ov.setAttribute("role", "dialog");
      ov.setAttribute("aria-label", L === "pt" ? "Introdução" : "Intro");
      ov.style.cssText = "position:fixed;inset:0;z-index:2147483600;background:" + NIGHT + ";overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:manipulation;opacity:" + (opts.fadeIn ? 0 : 1) + ";transition:opacity .45s ease";
      ov.innerHTML =
        '<style>' +
        '#skStory .sf{position:absolute;inset:0;opacity:0;transition:opacity .6s ease}' +
        '#skStory .sf.on{opacity:1}' +
        '#skStory .bg{position:absolute;inset:-6%;background-size:cover;background-position:center;filter:blur(22px) brightness(.45);transform:scale(1.05)}' +
        '#skStory .fg{position:absolute;inset:0;background-size:contain;background-repeat:no-repeat;background-position:center;transform-origin:50% 50%}' +
        '#skStory .sf.on .fg.zoom{animation:skz ' + (DUR + 900) + 'ms linear forwards}' +
        '@keyframes skz{from{transform:scale(1)}to{transform:scale(1.06)}}' +
        '#skStory .cap{position:absolute;left:0;right:0;bottom:0;padding:48px 24px max(26px,env(safe-area-inset-bottom));background:linear-gradient(to top,rgba(5,6,14,.92),rgba(5,6,14,.6) 60%,rgba(5,6,14,0));text-align:center;pointer-events:none}' +
        '#skStory .txt{display:inline-block;max-width:760px;color:#fbf6ec;font:700 clamp(18px,4.2vmin,30px)/1.3 Rubik,system-ui,sans-serif;text-shadow:0 2px 12px #000;opacity:0;transform:translateY(8px);transition:opacity .45s ease .25s,transform .45s ease .25s}' +
        '#skStory .txt.on{opacity:1;transform:none}' +
        '#skStory .dots{display:flex;gap:7px;justify-content:center;margin-top:14px}' +
        '#skStory .dots i{width:7px;height:7px;border-radius:50%;background:#ffffff40;transition:background .3s,transform .3s}' +
        '#skStory .dots i.on{background:#ffd84d;transform:scale(1.25)}' +
        '#skStory .skip{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));min-width:44px;height:40px;padding:0 16px;border:0;border-radius:20px;background:#0b0d1acc;color:#fbf6ec;font:700 15px Rubik,system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;box-shadow:0 0 0 1px #ffffff30}' +
        '#skStory .skip:focus-visible{outline:2px solid #7cf7ff;outline-offset:2px}' +
        '</style>' +
        '<div class="frames"></div>' +
        '<div class="cap"><span class="txt"></span><div class="dots">' + new Array(N + 1).join("<i></i>") + '</div></div>' +
        '<button class="skip" type="button">' + (L === "pt" ? "Pular ›" : "Skip ›") + '</button>';
      document.body.appendChild(ov);
      if (opts.fadeIn) requestAnimationFrame(function () { requestAnimationFrame(function () { ov.style.opacity = "1"; }); });

      var framesEl = ov.querySelector(".frames"), txt = ov.querySelector(".txt"), dots = ov.querySelectorAll(".dots i");
      var skipBtn = ov.querySelector(".skip");
      var cur = -1, timer = 0, ended = false, prevEl = null;

      function show(i) {
        cur = i;
        var src = "story/intro-" + (i + 1) + ".webp";
        var f = document.createElement("div");
        f.className = "sf";
        f.innerHTML = '<div class="bg" style="background-image:url(' + src + ')"></div><div class="fg' + (reduce ? "" : " zoom") + '" style="background-image:url(' + src + ')"></div>';
        framesEl.appendChild(f);
        var old = prevEl; prevEl = f;
        requestAnimationFrame(function () { requestAnimationFrame(function () { f.classList.add("on"); }); });
        if (old) setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 700);
        txt.classList.remove("on");
        setTimeout(function () { if (cur === i && !ended) { txt.textContent = T[i]; txt.classList.add("on"); } }, 120);
        for (var k = 0; k < dots.length; k++) dots[k].className = k === i ? "on" : "";
        clearTimeout(timer);
        timer = setTimeout(next, DUR + (i === N - 1 ? 600 : 0));
      }
      function next() { if (ended) return; if (cur >= N - 1) finish(); else show(cur + 1); }
      function finish() {
        if (ended) return; ended = true; clearTimeout(timer);
        removeEventListener("keydown", onKey, true);
        ov.style.opacity = "0";
        if (opts.onLeave) { try { opts.onLeave(); } catch (e) {} }
        setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); running = null; resolve(); }, 480);
      }
      function onKey(e) {
        e.stopPropagation();
        if (e.repeat) return;
        if (e.key === "Escape") { e.preventDefault(); finish(); }
        else if (e.key === "Enter" || e.key === " " || e.code === "Space" || e.key === "ArrowRight") { e.preventDefault(); next(); }
      }
      ov.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".skip")) return; next(); });
      skipBtn.addEventListener("click", function (e) { e.stopPropagation(); finish(); });
      addEventListener("keydown", onKey, true);
      show(0);
    });
    return running;
  }

  window.SKStory = { enabled: enabled, play: play, preload: preload };
})();
