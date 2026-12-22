/* Abertura do Moonkit Studio ao abrir o jogo, antes do menu.
 * O navegador só deixa tocar som depois de um toque. Se o som ainda estiver bloqueado,
 * aparece "Toque para começar" e a abertura toca com som depois do toque.
 * Toque, clique ou tecla pula a abertura. Enquanto ela toca, as teclas
 * (Espaço, Enter, setas) não chegam ao jogo, para não começar uma corrida sem querer.
 * Para tirar a abertura: apague as linhas de moonkit-intro.js e intro-boot.js no index.html.
 * (1.103) Depois da abertura toca a introdução da história (story-intro.js), que o jogador desliga nos Ajustes.
 *
 * (1.1) Fluidez: window.SK_INTRO diz ao laço do jogo o que fazer enquanto a abertura está na tela.
 *   1 = o jogo está carregando e desenha o menu normalmente (por trás do céu noturno parado);
 *   2 = a abertura está animando: o jogo não desenha nada, para não disputar o celular com ela;
 *   0 = acabou (ou não teve abertura).
 * A animação só começa depois que a página terminou de carregar e o jogo já desenhou uns quadros,
 * porque começar junto com o carregamento deixava os primeiros segundos aos trancos. */
(function () {
  var NIGHT = "#0b0d1a";
  var playing = true;
  window.SK_INTRO = 1;
  function guard(e) { if (playing) e.stopPropagation(); }
  addEventListener("keydown", guard, true);
  function done() { playing = false; window.SK_INTRO = 0; removeEventListener("keydown", guard, true); }
  if (!window.MoonkitIntro) { done(); return; }
  // o jogo recarregou para aplicar o progresso da nuvem (cloud-save.js): vai direto ao menu
  try { if (sessionStorage.getItem("sk_skipIntro")) { sessionStorage.removeItem("sk_skipIntro"); done(); return; } } catch (e) {}

  // pronto para animar: página carregada + dois quadros do jogo (ele monta o menu e as artes nesse tempo);
  // no máximo 4 s de espera, para nunca ficar presa no céu noturno
  function ready() {
    return new Promise(function (res) {
      var ok = false;
      function fin() { if (ok) return; ok = true; if (playing) window.SK_INTRO = 2; res(); }
      function frames() { requestAnimationFrame(function () { requestAnimationFrame(fin); }); }
      if (document.readyState === "complete") frames(); else addEventListener("load", frames);
      setTimeout(fin, 4000);
    });
  }
  // (1.103) depois da abertura vem a introdução da história (story-intro.js), se estiver ligada nos Ajustes.
  // Ela entra por baixo da abertura quando a abertura começa a sumir, então o menu não pisca entre as duas.
  function play() {
    var story = !!(window.SKStory && window.SKStory.enabled()), storyP = null;
    function leave() {
      if (story) { try { storyP = window.SKStory.play({ onLeave: function () { window.SK_INTRO = 0; } }); return; } catch (e) {} }
      window.SK_INTRO = 0;
    }
    function after() { if (storyP) storyP.then(done, done); else done(); }
    window.MoonkitIntro.play({ night: NIGHT, ready: ready(), onLeave: leave }).then(after, after);
  }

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
