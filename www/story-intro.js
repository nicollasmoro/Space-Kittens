/* Introdução da história (8 quadros), logo depois da abertura do Moonkit Studio.
 * - (1.105) Os quadros ficam lado a lado: o jogador desliza o dedo para ir e voltar entre eles.
 *   Cada quadro também passa sozinho depois de uns 4 s; quem desliza ganha mais tempo no quadro.
 *   As bolinhas embaixo mostram onde ele está e levam direto ao quadro tocado.
 *   No último quadro, deslizar para a frente ou tocar em "Jogar" termina a introdução.
 * - (1.105) Enquanto a introdução toca, a tela do celular fica acesa (window.SKAwake, em
 *   native-bridge.js; no navegador usa o Wake Lock, quando existe).
 * - No topo, a caixa "Não exibir novamente": marcada, a introdução não toca mais ao abrir o jogo
 *   (S.story = false), até o jogador religar em Ajustes > "Introdução da história".
 *   "Ver introdução" nos Ajustes mostra de novo quando ele quiser.
 * - Teclado: setas mudam de quadro, Enter/Espaço avançam, Esc termina.
 * - As imagens são verticais, em www/story/intro-1.webp até intro-8.webp (900x1600).
 *   Com o celular em pé, a imagem ocupa a tela toda; deitado, ela fica no meio, com o fundo desfocado.
 * Uso: window.SKStory.enabled() diz se deve tocar ao abrir o jogo;
 *      window.SKStory.play() devolve uma promessa que termina quando a introdução some. */
(function () {
  var NIGHT = "#0b0d1a", N = 8, DUR = 4000, AFTER_SWIPE = 6500;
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
  // guarda a escolha: pelo jogo (window.SKStorySet, no index.html), que também atualiza os Ajustes,
  // ou direto no save, se o jogo ainda não tiver carregado
  function setEnabled(on) {
    if (window.SKStorySet) { try { window.SKStorySet(on); return; } catch (e) {} }
    try {
      var p = localStorage.getItem("sk_sandbox") === "1" ? "flipsbx_" : "flip_", o = settings();
      o.story = !!on; localStorage.setItem(p + "settings", JSON.stringify(o));
    } catch (e) {}
  }

  // tela acesa enquanto a introdução toca: no app pelo plugin nativo; no navegador pelo Wake Lock
  var lock = null;
  function awake(on) {
    if (window.SKAwake) { try { window.SKAwake.set(on); } catch (e) {} return; }
    try {
      if (on && navigator.wakeLock && !lock) navigator.wakeLock.request("screen").then(function (l) { lock = l; }, function () {});
      if (!on && lock) { lock.release().catch(function () {}); lock = null; }
    } catch (e) {}
  }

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
      ov.style.cssText = "position:fixed;inset:0;z-index:2147483600;background:" + NIGHT + ";overflow:hidden;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;opacity:" + (opts.fadeIn ? 0 : 1) + ";transition:opacity .45s ease";
      var slides = "";
      for (var i = 0; i < N; i++) {
        var src = "story/intro-" + (i + 1) + ".webp";
        slides += '<div class="sl" style="left:' + (i * 100) + '%"><div class="bg" style="background-image:url(' + src + ')"></div><div class="fg' + (reduce ? "" : " zoom") + '" style="background-image:url(' + src + ')"></div></div>';
      }
      var dotsH = "";
      for (var d = 0; d < N; d++) dotsH += '<button type="button" aria-label="' + (d + 1) + '"></button>';
      ov.innerHTML =
        '<style>' +
        '#skStory .trk{position:absolute;inset:0;will-change:transform}' +
        '#skStory .trk.anim{transition:transform .38s cubic-bezier(.2,.8,.2,1)}' +
        '#skStory .sl{position:absolute;top:0;bottom:0;width:100%;overflow:hidden}' +
        '#skStory .bg{position:absolute;inset:-6%;background-size:cover;background-position:center;filter:blur(22px) brightness(.45);transform:scale(1.05)}' +
        '#skStory .fg{position:absolute;inset:0;background-size:contain;background-repeat:no-repeat;background-position:center;transform-origin:50% 50%}' +
        '@media (orientation:portrait){#skStory .fg{background-size:cover}#skStory .bg{display:none}}' +
        '#skStory .sl.on .fg.zoom{animation:skz 7s linear forwards}' +
        '@keyframes skz{from{transform:scale(1)}to{transform:scale(1.06)}}' +
        '#skStory .cap{position:absolute;left:0;right:0;bottom:0;padding:48px 24px max(22px,env(safe-area-inset-bottom));background:linear-gradient(to top,rgba(5,6,14,.92),rgba(5,6,14,.6) 60%,rgba(5,6,14,0));text-align:center;pointer-events:none}' +
        '#skStory .txt{display:inline-block;max-width:760px;color:#fbf6ec;font:700 clamp(18px,4.2vmin,30px)/1.3 Rubik,system-ui,sans-serif;text-shadow:0 2px 12px #000;opacity:0;transform:translateY(8px);transition:opacity .4s ease .15s,transform .4s ease .15s}' +
        '#skStory .txt.on{opacity:1;transform:none}' +
        '#skStory .nav{display:flex;align-items:center;justify-content:center;gap:4px;margin-top:12px;min-height:44px;pointer-events:auto}' +
        '#skStory .dots{display:flex}' +
        '#skStory .dots button{width:22px;height:30px;padding:0;border:0;background:none;cursor:pointer;display:flex;align-items:center;justify-content:center}' +
        '#skStory .dots button:after{content:"";width:7px;height:7px;border-radius:50%;background:#ffffff40;transition:background .3s,transform .3s}' +
        '#skStory .dots button.on:after{background:#ffd84d;transform:scale(1.3)}' +
        '#skStory .hint{color:#fbf6ecb0;font:600 13px Rubik,system-ui,sans-serif;margin-top:6px;transition:opacity .4s}' +
        '#skStory .go{display:none;margin-left:10px;height:40px;padding:0 20px;border:0;border-radius:20px;background:#ffd84d;color:#0b0d1a;font:800 15px Rubik,system-ui,sans-serif;cursor:pointer}' +
        '#skStory.last .go{display:block}' +
        '#skStory .go:focus-visible,#skStory .dots button:focus-visible{outline:2px solid #7cf7ff;outline-offset:2px}' +
        '#skStory .dsa{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));display:flex;align-items:center;gap:9px;min-height:40px;padding:0 14px 0 10px;border-radius:20px;background:#0b0d1acc;color:#fbf6ec;font:600 14px Rubik,system-ui,sans-serif;cursor:pointer;box-shadow:0 0 0 1px #ffffff30}' +
        '#skStory .dsa input{position:absolute;opacity:0;width:1px;height:1px;margin:0}' +
        '#skStory .dsa .bx{width:20px;height:20px;border-radius:5px;border:2px solid #fbf6ecaa;display:flex;align-items:center;justify-content:center;flex:none;transition:background .2s,border-color .2s}' +
        '#skStory .dsa .bx:after{content:"";width:5px;height:10px;border:solid #0b0d1a;border-width:0 3px 3px 0;transform:rotate(45deg) translate(-1px,-1px);opacity:0}' +
        '#skStory .dsa input:checked+.bx{background:#ffd84d;border-color:#ffd84d}' +
        '#skStory .dsa input:checked+.bx:after{opacity:1}' +
        '#skStory .dsa input:focus-visible+.bx{outline:2px solid #7cf7ff;outline-offset:2px}' +
        '</style>' +
        '<div class="trk">' + slides + '</div>' +
        '<div class="cap"><span class="txt"></span>' +
        '<div class="nav"><div class="dots">' + dotsH + '</div><button type="button" class="go">' + (L === "pt" ? "Jogar ›" : "Play ›") + '</button></div>' +
        '<div class="hint">' + (L === "pt" ? "Deslize para ver os quadros" : "Swipe to browse the frames") + '</div></div>' +
        '<label class="dsa"><input type="checkbox"' + (enabled() ? "" : " checked") + '><span class="bx"></span><span>' + (L === "pt" ? "Não exibir novamente" : "Don't show again") + '</span></label>';
      document.body.appendChild(ov);
      if (opts.fadeIn) requestAnimationFrame(function () { requestAnimationFrame(function () { ov.style.opacity = "1"; }); });
      awake(true);

      var trk = ov.querySelector(".trk"), sl = ov.querySelectorAll(".sl"), txt = ov.querySelector(".txt");
      var dots = ov.querySelectorAll(".dots button"), hint = ov.querySelector(".hint");
      var dsa = ov.querySelector(".dsa"), box = ov.querySelector(".dsa input"), goBtn = ov.querySelector(".go");
      var cur = -1, timer = 0, ended = false, swiped = false;

      function W() { return ov.clientWidth || innerWidth || 1; }
      function place(dx, anim) {
        if (anim) trk.classList.add("anim"); else trk.classList.remove("anim");
        trk.style.transform = "translate3d(" + (-cur * W() + (dx || 0)) + "px,0,0)";
      }
      function show(i, wait) {
        i = Math.max(0, Math.min(N - 1, i));
        var changed = i !== cur;
        cur = i;
        place(0, true);
        if (changed) {
          for (var k = 0; k < N; k++) { sl[k].className = k === i ? "sl on" : "sl"; dots[k].className = k === i ? "on" : ""; }
          if (i === N - 1) ov.classList.add("last"); else ov.classList.remove("last");
          txt.classList.remove("on");
          setTimeout(function () { if (cur === i && !ended) { txt.textContent = T[i]; txt.classList.add("on"); } }, 90);
        }
        clearTimeout(timer);
        timer = setTimeout(next, wait || (DUR + (i === N - 1 ? 1500 : 0)));
      }
      function next(wait) { if (ended) return; if (cur >= N - 1) finish(); else show(cur + 1, wait); }
      function prev(wait) { if (ended) return; show(cur - 1, wait); }
      function finish() {
        if (ended) return; ended = true; clearTimeout(timer);
        removeEventListener("keydown", onKey, true);
        removeEventListener("resize", onResize);
        awake(false);
        ov.style.opacity = "0";
        if (opts.onLeave) { try { opts.onLeave(); } catch (e) {} }
        setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); running = null; resolve(); }, 480);
      }
      function userMoved() { if (!swiped) { swiped = true; hint.style.opacity = "0"; } }

      // deslizar: o quadro acompanha o dedo; soltar depois de 1/6 da tela (ou num movimento rápido) troca de quadro
      var drag = null;
      ov.addEventListener("pointerdown", function (e) {
        if (ended || (e.target.closest && e.target.closest(".dsa,.nav"))) return;
        drag = { id: e.pointerId, x: e.clientX, t: Date.now(), dx: 0 };
        clearTimeout(timer);
        try { ov.setPointerCapture(e.pointerId); } catch (x) {}
      });
      ov.addEventListener("pointermove", function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        var dx = e.clientX - drag.x;
        if (cur === 0 && dx > 0) dx *= .35; // no primeiro quadro não há para onde voltar: o quadro só cede um pouco
        drag.dx = dx;
        place(dx, false);
      });
      function release(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var dx = drag.dx, fast = Math.abs(dx) > 30 && Date.now() - drag.t < 260;
        drag = null;
        if (dx < 0 && (fast || -dx > W() / 6)) { userMoved(); next(AFTER_SWIPE); }
        else if (dx > 0 && cur > 0 && (fast || dx > W() / 6)) { userMoved(); prev(AFTER_SWIPE); }
        else show(cur, AFTER_SWIPE); // volta para o lugar
      }
      ov.addEventListener("pointerup", release);
      ov.addEventListener("pointercancel", release);

      for (var b = 0; b < N; b++) (function (k) { dots[k].addEventListener("click", function (e) { e.stopPropagation(); userMoved(); show(k, AFTER_SWIPE); }); })(b);
      goBtn.addEventListener("click", function (e) { e.stopPropagation(); finish(); });
      dsa.addEventListener("click", function (e) { e.stopPropagation(); });
      box.addEventListener("change", function () { setEnabled(!box.checked); });

      function onKey(e) {
        if (e.target === box) { e.stopPropagation(); return; } // Espaço marca a caixa, não avança
        if (e.target && e.target.tagName === "BUTTON" && (e.key === "Enter" || e.key === " ")) { e.stopPropagation(); return; } // botão em foco
        e.stopPropagation();
        if (e.repeat) return;
        if (e.key === "Escape") { e.preventDefault(); finish(); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); prev(AFTER_SWIPE); }
        else if (e.key === "Enter" || e.key === " " || e.code === "Space" || e.key === "ArrowRight") { e.preventDefault(); next(AFTER_SWIPE); }
      }
      function onResize() { place(0, false); }
      addEventListener("keydown", onKey, true);
      addEventListener("resize", onResize);
      show(0);
    });
    return running;
  }

  window.SKStory = { enabled: enabled, setEnabled: setEnabled, play: play, preload: preload };
})();
