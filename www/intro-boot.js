/* Abertura do Moonkit Studio ao abrir o jogo, antes do menu.
 * O navegador só deixa tocar som depois de um toque. Se o som ainda estiver bloqueado,
 * aparece "Toque para começar" e a abertura toca com som depois do toque.
 * Toque, clique ou tecla pula a abertura. Enquanto ela toca, as teclas
 * (Espaço, Enter, setas) não chegam ao jogo, para não começar uma corrida sem querer.
 * Para tirar a abertura: apague as linhas de moonkit-intro.js e intro-boot.js no index.html. */
(function () {
  var NIGHT = "#0b0d1a";
  var playing = true;
  function guard(e) { if (playing) e.stopPropagation(); }
  addEventListener("keydown", guard, true);
  function done() { playing = false; removeEventListener("keydown", guard, true); }
  if (!window.MoonkitIntro) { done(); return; }
  // o jogo recarregou para aplicar o progresso da nuvem (cloud-save.js): vai direto ao menu
  try { if (sessionStorage.getItem("sk_skipIntro")) { sessionStorage.removeItem("sk_skipIntro"); done(); return; } } catch (e) {}

  function play() { window.MoonkitIntro.play({ night: NIGHT }).then(done, done); }

  // o som já está liberado? (no app Android costuma estar; no navegador e no app do Claude, não)
  function soundReady() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return true;
      var c = new AC(), ok = c.state === "running";
      if (c.close) c.close();
      return ok;
    } catch (e) { return true; }
  }

  function pt() {
    try { var o = JSON.parse(localStorage.getItem("flip_settings") || "{}"); if (o.lang) return o.lang !== "en"; } catch (e) {}
    return /^pt/i.test(navigator.language || "pt");
  }

  function gate() {
    if (soundReady()) { play(); return; }
    var g = document.createElement("div");
    g.setAttribute("role", "button");
    g.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:" + NIGHT + ";display:flex;align-items:center;justify-content:center;color:#FBF6EC;font:700 22px Rubik,system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none";
    g.innerHTML = '<style>@keyframes mkgate{0%,100%{opacity:.45}50%{opacity:1}}</style><span style="animation:mkgate 1.6s ease-in-out infinite">' + (pt() ? "Toque para começar" : "Tap to start") + "</span>";
    document.body.appendChild(g);
    var gone = false;
    function go() {
      if (gone) return; gone = true;
      g.removeEventListener("click", go);
      removeEventListener("keydown", onKey, true);
      play(); // dentro do toque: o navegador libera o som da abertura
      setTimeout(function () { if (g.parentNode) g.parentNode.removeChild(g); }, 60);
    }
    function onKey(e) { if (e.key === "Enter" || e.key === " " || e.code === "Space") go(); }
    g.addEventListener("click", go);
    addEventListener("keydown", onKey, true);
  }

  if (document.body) gate(); else document.addEventListener("DOMContentLoaded", gate);
})();
