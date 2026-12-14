/* Abertura do Moonkit Studio ao abrir o jogo, antes do menu.
 * Toque, clique ou tecla pula a abertura. Enquanto ela toca, as teclas
 * (Espaço, Enter, setas) não chegam ao jogo, para não começar uma corrida sem querer.
 * Para tirar a abertura: apague as linhas de moonkit-intro.js e intro-boot.js no index.html. */
(function () {
  var playing = true;
  function guard(e) { if (playing) e.stopPropagation(); }
  addEventListener("keydown", guard, true);
  function done() { playing = false; removeEventListener("keydown", guard, true); }
  if (!window.MoonkitIntro) { done(); return; }
  function go() { window.MoonkitIntro.play({ night: "#0b0d1a" }).then(done, done); }
  if (document.body) go(); else document.addEventListener("DOMContentLoaded", go);
})();
