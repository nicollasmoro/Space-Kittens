/* =====================================================================
   Space Kittens — progresso na nuvem (Google Play Games / Saved Games)
   ---------------------------------------------------------------------
   iPhone: o mesmo código usa o iCloud (plugin SKICloud, em
   ios/App/App/SKICloudPlugin.swift), que responde igual ao do Android.
   Só o que está marcado com IOS muda; no Android tudo segue como antes.

   Só faz alguma coisa no app Android, com o Play Games configurado
   (plugin SKPlayGames, em PlayGamesPlugin.java). No navegador, ou sem
   o ID do Play Games, nada aqui roda e o jogo salva só no aparelho,
   como sempre.

   Como funciona:
   - O save local (localStorage, chaves "flip_...") continua sendo o
     principal. A nuvem é uma cópia dele na conta Google Play Games.
   - Ao abrir: o Play Games faz login sozinho. Se der certo, o jogo baixa
     a nuvem e junta com o save local (regra abaixo). Se a nuvem trouxe
     algo novo, o jogo recarrega já no menu, sem a abertura.
   - Depois: quando o save local muda, sobe para a nuvem (no máximo uma vez
     por minuto) e também quando o app vai para segundo plano.
   - Nada é enviado antes de a nuvem ser lida, para um celular novo, com o
     save vazio, nunca apagar o progresso da nuvem.

   Regra para juntar (nunca perder progresso):
   - Recordes, corridas, mundo mais longe e chefes vencidos: fica o maior.
   - Estrelas, mundos vistos, dicas vistas e itens da coleção: soma os dois.
   - Habilidades: fica o nível maior de cada uma.
   - "Sem anúncios": se um dos dois tem, fica.
   - Faíscas vermelhas: as listas de compras e de gastos se somam (cada uma tem um código próprio),
     então nenhuma compra se perde e nenhum gasto conta duas vezes.
   - Sequência do prêmio diário: fica a do aparelho que pegou o prêmio
     mais recente (para não pegar o mesmo dia duas vezes).
   - Faíscas, inventário, missões e o resto (visual escolhido etc.): ficam do save com mais
     corridas; empate, do que mudou por último. (Faíscas não usam "o maior"
     porque gastar no menu e depois juntar devolveria as faíscas gastas.)
   - Não vão para a nuvem: ajustes do aparelho (idioma, som, qualidade),
     fantasmas do Desafio Diário e contador de anúncios do dia.
   ===================================================================== */
(function () {
  'use strict';

  var off = {
    available: function () { return false; },
    dirty: function () {},
    row: function () { return ''; },
    signIn: function () { return Promise.resolve(); }
  };
  var Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) { window.SKCloud = off; return; }

  function plugin(name) {
    try {
      if (Cap.Plugins && Cap.Plugins[name]) return Cap.Plugins[name];
      if (Cap.registerPlugin) return Cap.registerPlugin(name);
    } catch (e) {}
    return null;
  }
  // iPhone usa o iCloud; Android continua com o Google Play Games
  var IOS = !!(Cap.getPlatform && Cap.getPlatform() === 'ios');
  var PG = plugin(IOS ? 'SKICloud' : 'SKPlayGames');
  if (!PG) { window.SKCloud = off; return; }

  var PFX = 'flip_';
  var SKIP = /^flip_(settings$|tipsReplay$|adCont$|ghost_|death_)/;
  var MAXK = /^flip_(runs|bestWorld|bosses|best_.+)$/;
  var MIN_GAP = 60000;   // no máximo um envio por minuto
  var MIN_WAIT = 15000;  // espera um pouco depois da última mudança
  var T_KEY = 'skc_t';   // quando o save local mudou por último (não vai para a nuvem)

  var st = {
    available: false, signedIn: false, name: '', loaded: false,
    dirty: false, lastSave: 0, timer: 0, savedAt: 0, err: '', waitMenu: 0, signingIn: false
  };

  function log() { try { console.log.apply(console, ['[SK nuvem]'].concat([].slice.call(arguments))); } catch (e) {} }
  function isPt() {
    try { var o = JSON.parse(localStorage.getItem('flip_settings') || '{}'); if (o.lang) return o.lang !== 'en'; } catch (e) {}
    return /^pt/i.test(navigator.language || 'pt');
  }
  function L(pt, en) { return isPt() ? pt : en; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function refreshUI() { try { if (window.SKRebuildSettings) window.SKRebuildSettings(); } catch (e) {} }
  function gameState() { try { return window.SKGameState ? window.SKGameState() : 'menu'; } catch (e) { return 'menu'; } }

  // uma operação da nuvem por vez
  var chain = Promise.resolve();
  function queue(fn) { var p = chain.then(fn); chain = p.catch(function () {}); return p; }

  /* ---------- save local ---------- */
  function readLocal() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf(PFX) !== 0 || SKIP.test(k)) continue;
        try { out[k] = JSON.parse(localStorage.getItem(k)); } catch (e) {}
      }
    } catch (e) {}
    return out;
  }
  function localTime() { try { return +localStorage.getItem(T_KEY) || 0; } catch (e) { return 0; } }
  function runsOf(keys) { return Math.max(0, Math.floor(+keys.flip_runs || 0)); }

  /* ---------- juntar local + nuvem ---------- */
  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function union(a, b) {
    var out = a.slice(), seen = {};
    a.forEach(function (x) { seen[JSON.stringify(x)] = 1; });
    b.forEach(function (x) { var s = JSON.stringify(x); if (!seen[s]) { seen[s] = 1; out.push(x); } });
    return out;
  }
  function mergeVal(k, p, o) {
    if (MAXK.test(k) && typeof p === 'number' && typeof o === 'number') return Math.max(p, o);
    if (k === 'flip_noAds') return !!p || !!o;
    if (Array.isArray(p) && Array.isArray(o)) return union(p, o);
    if (k === 'flip_skills' && isObj(p) && isObj(o)) {
      var s = {}, x;
      for (x in o) s[x] = o[x];
      for (x in p) s[x] = (x in o) ? Math.max(+p[x] || 0, +o[x] || 0) : p[x];
      return s;
    }
    if (k === 'flip_owned' && isObj(p) && isObj(o)) {
      var w = {}, c;
      for (c in o) w[c] = o[c];
      for (c in p) w[c] = (Array.isArray(p[c]) && Array.isArray(o[c])) ? union(p[c], o[c]) : p[c];
      return w;
    }
    if (k === 'flip_streak' && isObj(p) && isObj(o)) {
      // fica a sequência do prêmio diário pego por último (datas "ano-mês-dia")
      var dp = String(p.last || '').split('-').map(Number), dq = String(o.last || '').split('-').map(Number);
      var np = (dp[0] || 0) * 10000 + (dp[1] || 0) * 100 + (dp[2] || 0), nq = (dq[0] || 0) * 10000 + (dq[1] || 0) * 100 + (dq[2] || 0);
      return nq > np ? o : p;
    }
    return p; // faíscas, inventário, missões e o resto: do save principal
  }
  function merge(loc, cloud, lt, ct) {
    var lr = runsOf(loc), cr = runsOf(cloud);
    var localMain = lr > cr || (lr === cr && lt >= ct);
    var P = localMain ? loc : cloud, O = localMain ? cloud : loc;
    var out = {}, all = {}, k;
    for (k in loc) all[k] = 1;
    for (k in cloud) all[k] = 1;
    for (k in all) {
      if (SKIP.test(k)) continue;
      if (!(k in P)) out[k] = O[k];
      else if (!(k in O)) out[k] = P[k];
      else out[k] = mergeVal(k, P[k], O[k]);
    }
    return out;
  }
  // compara sem ligar para a ordem das chaves nem dos itens das listas
  function canon(x) {
    if (Array.isArray(x)) return '[' + x.map(canon).sort().join(',') + ']';
    if (isObj(x)) return '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
    return JSON.stringify(x);
  }
  function same(a, b) {
    var k;
    for (k in a) if (!(k in b) || canon(a[k]) !== canon(b[k])) return false;
    for (k in b) if (!(k in a)) return false;
    return true;
  }

  /* ---------- aplicar no aparelho (recarrega o jogo no menu) ---------- */
  function applyAndReload(merged, cloudT) {
    var n = 0;
    try { n = +sessionStorage.getItem('skc_reloads') || 0; } catch (e) {}
    if (n >= 2) { log('já recarregou 2 vezes, não recarrega de novo'); return false; }
    try {
      for (var k in merged) localStorage.setItem(k, JSON.stringify(merged[k]));
      if (cloudT > localTime()) localStorage.setItem(T_KEY, String(cloudT));
      sessionStorage.setItem('skc_reloads', String(n + 1));
      sessionStorage.setItem('sk_skipIntro', '1');
      sessionStorage.setItem('skc_restored', '1');
    } catch (e) { log('não gravou', e); return false; }
    location.reload();
    return true;
  }

  /* ---------- baixar e juntar ---------- */
  function syncDown() {
    return queue(function () {
      return PG.load().then(function (r) {
        var cloud = null;
        if (r && r.found) { try { cloud = JSON.parse(r.data); } catch (e) { cloud = null; } }
        if (!cloud || !isObj(cloud.keys)) {
          // nuvem vazia (primeira vez): sobe o save deste aparelho
          st.loaded = true; st.dirty = true; st.err = '';
          refreshUI();
          return 'up';
        }
        if (gameState() !== 'menu') {
          // no meio de uma corrida: junta quando voltar para o menu
          if (!st.waitMenu) st.waitMenu = setInterval(function () {
            if (gameState() === 'menu') { clearInterval(st.waitMenu); st.waitMenu = 0; syncDown(); }
          }, 1500);
          return 'wait';
        }
        var loc = readLocal();
        var merged = merge(loc, cloud.keys, localTime(), +cloud.t || 0);
        st.err = '';
        if (!same(merged, loc)) {
          if (applyAndReload(merged, +cloud.t || 0)) return 'reload';
        }
        st.loaded = true;
        if (!same(merged, cloud.keys)) st.dirty = true;
        refreshUI();
        return 'ok';
      });
    }).then(function (res) {
      if (res === 'up' || res === 'ok') return saveNow();
    }).catch(function (e) {
      st.err = L('Não deu para ler a nuvem agora.', "Couldn't read the cloud right now.");
      handleError(e);
    });
  }

  /* ---------- enviar ---------- */
  function describe(keys) {
    var runs = runsOf(keys), best = 0;
    for (var k in keys) if (/^flip_best_/.test(k) && typeof keys[k] === 'number') best = Math.max(best, keys[k]);
    return 'Space Kittens · ' + L('recorde ' + Math.round(best) + ' m · ' + runs + ' corridas',
                                  'best ' + Math.round(best) + ' m · ' + runs + ' runs');
  }
  function saveNow() {
    if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
    if (!st.loaded || !st.signedIn || !st.dirty) return Promise.resolve();
    return queue(function () {
      st.dirty = false;
      var keys = readLocal();
      var payload = JSON.stringify({ v: 1, t: localTime() || Date.now(), app: window.SK_VER || '', keys: keys });
      return PG.save({ data: payload, progress: String(runsOf(keys)), description: describe(keys) }).then(function () {
        st.lastSave = Date.now(); st.savedAt = st.lastSave; st.err = '';
        refreshUI();
      });
    }).catch(function (e) {
      st.dirty = true;
      st.err = L('Não deu para salvar na nuvem agora. O jogo tenta de novo depois.', "Couldn't save to the cloud right now. The game will try again later.");
      handleError(e);
    });
  }
  function schedule() {
    if (!st.loaded || !st.signedIn || st.timer) return;
    var wait = Math.max(MIN_WAIT, MIN_GAP - (Date.now() - st.lastSave));
    // (1.09) não envia para a nuvem no meio da corrida (ler e mandar todo o progresso pesa e travava o jogo);
    // espera a corrida acabar, a pausa ou o menu
    st.timer = setTimeout(function tick() {
      if (gameState() === 'play') { st.timer = setTimeout(tick, 3000); return; }
      st.timer = 0; saveNow();
    }, wait);
  }
  // explica os códigos de erro mais comuns do Google Play Games
  function explain(code) {
    code = String(code || '');
    if (code === '10') return L('a credencial do app não bate com a Play Console (SHA-1 ou nome do pacote)', "the app credential doesn't match Play Console (SHA-1 or package name)");
    if (code === '7') return L('sem internet', 'no internet');
    if (code === '4') return IOS ? L('o iCloud está desligado neste iPhone', 'iCloud is off on this iPhone') : L('precisa entrar no Play Games', 'Play Games sign-in needed');
    return '';
  }
  function withCode(msg, code) {
    if (!code || code === 'error') return msg;
    var ex = explain(code);
    return msg + ' (' + L('código ', 'code ') + code + (ex ? ': ' + ex : '') + ')';
  }
  function handleError(e) {
    var code = e && (e.code || e.errorCode);
    log('erro', code, e && e.message);
    if (String(code) === '4') { st.signedIn = false; st.err = ''; } // SIGN_IN_REQUIRED
    else if (st.err) st.err = withCode(st.err, String(code || ''));
    refreshUI();
  }

  /* ---------- login ---------- */
  function setStatus(r) {
    r = r || {};
    st.available = !!r.available;
    st.signedIn = !!r.signedIn;
    st.name = r.name || '';
    st.loginErr = (!st.signedIn && r.error) ? String(r.error) : '';
    refreshUI();
  }
  function signIn() {
    if (st.signingIn) return Promise.resolve();
    st.signingIn = true; st.err = ''; refreshUI();
    return PG.signIn().then(function (r) {
      st.signingIn = false;
      setStatus(r);
      if (!st.signedIn) { st.err = withCode(L('Login não concluído.', 'Sign-in not completed.'), st.loginErr); refreshUI(); return; }
      if (!st.loaded) return syncDown();
      return saveNow();
    }).catch(function (e) {
      st.signingIn = false;
      st.err = L('Não deu para conectar agora.', "Couldn't connect right now.");
      handleError(e);
    });
  }

  /* ---------- linha nos Ajustes ---------- */
  function hhmm(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function row(TX) {
    TX = TX || L;
    if (!st.available) return '';
    var info, btn;
    if (st.signedIn) {
      info = TX('Conectado', 'Connected') + (st.name ? TX(' como ', ' as ') + esc(st.name) : IOS ? TX(' ao iCloud', ' to iCloud') : '') + '. ' +
        (st.savedAt ? TX('Salvo na nuvem às ', 'Saved to the cloud at ') + hhmm(st.savedAt) + '.'
          : st.loaded ? TX('Seu progresso está guardado na sua conta.', 'Your progress is kept in your account.')
          : TX('Lendo a nuvem…', 'Reading the cloud…'));
      btn = '<button class="tog on" disabled aria-disabled="true">' + TX('✓ Conectado', '✓ Connected') + '</button>';
    } else if (IOS) {
      info = TX('Entre no iCloud nos Ajustes do iPhone para guardar seu progresso e recuperar se trocar de celular ou reinstalar o jogo.',
                'Sign in to iCloud in iPhone Settings to keep your progress and get it back if you change phones or reinstall the game.');
      btn = '<button id="cloudBtn" class="tog">' + (st.signingIn ? TX('Conferindo…', 'Checking…') : TX('Conferir', 'Check')) + '</button>';
    } else {
      info = TX('Entre com o Google Play Games para guardar seu progresso e recuperar se trocar de celular ou reinstalar o jogo.',
                'Sign in with Google Play Games to keep your progress and get it back if you change phones or reinstall the game.');
      btn = '<button id="cloudBtn" class="tog">' + (st.signingIn ? TX('Conectando…', 'Connecting…') : TX('Conectar', 'Connect')) + '</button>';
    }
    if (!IOS && !st.signedIn && st.loginErr && !st.err) info += ' <span style="color:#ff9a9a">' + esc(withCode(L('O login automático falhou.', 'Automatic sign-in failed.'), st.loginErr)) + '</span>';
    if (st.err) info += ' <span style="color:#ff9a9a">' + esc(st.err) + '</span>';
    return '<div class="row"><div><b>' + TX('Progresso na nuvem', 'Cloud save') + '</b><small>' + info + '</small></div>' + btn + '</div>';
  }

  /* ---------- aviso "progresso restaurado" ---------- */
  function toastRestored() {
    var ok = false;
    try { ok = !!sessionStorage.getItem('skc_restored'); sessionStorage.removeItem('skc_restored'); } catch (e) {}
    if (!ok) return;
    function show() {
      var t = document.createElement('div');
      t.textContent = IOS ? L('☁ Progresso recuperado do seu iCloud', '☁ Progress restored from your iCloud')
        : L('☁ Progresso recuperado da sua conta Google Play Games', '☁ Progress restored from your Google Play Games account');
      t.style.cssText = 'position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147483000;' +
        'background:rgba(20,26,52,.94);color:#fff;font:600 14px Rubik,system-ui,sans-serif;padding:10px 16px;border-radius:12px;' +
        'box-shadow:0 6px 24px rgba(0,0,0,.35);transition:opacity .5s;pointer-events:none;max-width:90vw;text-align:center';
      document.body.appendChild(t);
      setTimeout(function () { t.style.opacity = '0'; }, 3200);
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3900);
    }
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }

  /* ---------- ligar ---------- */
  window.SKCloud = {
    available: function () { return st.available; },
    // chamado pelo jogo a cada store.set (k sem o "flip_")
    dirty: function (k) {
      if (k && SKIP.test(PFX + k)) return;
      try { localStorage.setItem(T_KEY, String(Date.now())); } catch (e) {}
      st.dirty = true;
      schedule();
    },
    row: row,
    signIn: signIn
  };

  toastRestored();
  // passou um tempo sem recarregar: libera novas recargas nesta sessão
  setTimeout(function () { try { sessionStorage.removeItem('skc_reloads'); } catch (e) {} }, 30000);

  var App = plugin('App');
  if (App) {
    App.addListener('pause', function () { if (st.dirty) saveNow(); });
    App.addListener('resume', function () { if (st.signedIn && st.loaded) syncDown(); });
  }

  // iPhone: o iCloud avisa quando chega uma versão mais nova (outro aparelho, ou o primeiro download num iPhone novo).
  // Junta de novo e reenvia, porque a Apple descarta o que foi gravado antes desse primeiro download.
  if (IOS && PG.addListener) {
    try { PG.addListener('changed', function () { if (st.signedIn) { st.dirty = true; syncDown(); } }); } catch (e) {}
  }

  PG.status().then(function (r) {
    setStatus(r);
    if (st.signedIn) return syncDown();
  }).catch(function (e) { log('status falhou', e && e.message); });
})();
