/* =====================================================================
   Space Kittens — ponte com o app nativo (Capacitor / Android e iPhone)
   ---------------------------------------------------------------------
   iPhone: os plugins do iOS (pasta ios/App/App) têm os mesmos nomes e
   respondem igual aos do Android. Só o que está marcado com IOS muda;
   no Android tudo segue como antes.

   Só faz alguma coisa dentro do app. No navegador nada aqui roda e o
   jogo funciona igual a antes.

   O que este arquivo liga:
     1. Tela cheia (esconde barra de status e de navegação)
     2. Botão "voltar" do Android (pausa / fecha menus / minimiza)
     3. window.SKAds  → vídeos com recompensa (AdMob)
     4. window.SKShop → loja de faíscas vermelhas (Google Play Billing)
     5. window.SKOrient → tela deitada só durante a partida

   >>> ANTES DE PUBLICAR: preencha o bloco CONFIG abaixo. <<<
   ===================================================================== */
(function () {
  'use strict';

  var CONFIG = {
    // Liga o AdMob (vídeos premiados em "continuar" e "dobrar faíscas").
    adsEnabled: true,

    // ID do bloco de anúncio "Premiado" (rewarded) do AdMob — NÃO é o App ID.
    // Enquanto estiver vazio, o jogo usa o anúncio de TESTE do Google.
    // Nunca publique na loja com anúncios de teste.
    admobRewardedId: 'ca-app-pub-4425166655677728/1382783599',

    // iPhone: ID do bloco "Premiado" do app iOS no AdMob (é outro, criado no app iOS do AdMob).
    // Enquanto estiver vazio, o iPhone usa o anúncio de TESTE do Google.
    admobRewardedIdIos: '',

    // Loja de faíscas vermelhas (Google Play Billing). Ela só aparece no jogo quando a chave de licença
    // (play_license_key em android/app/src/main/res/values/strings.xml) estiver preenchida e os pacotes
    // abaixo estiverem criados e ativos na Play Console, com os mesmos IDs.
    shopEnabled: true,
    redPacks: ['vermelhas_100', 'vermelhas_270', 'vermelhas_580', 'vermelhas_1250', 'vermelhas_2000', 'vermelhas_3500']
  };

  var Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;
  var IOS = !!(Cap.getPlatform && Cap.getPlatform() === 'ios');

  function plugin(name) {
    try {
      if (Cap.Plugins && Cap.Plugins[name]) return Cap.Plugins[name];
      if (Cap.registerPlugin) return Cap.registerPlugin(name);
    } catch (e) {}
    return null;
  }
  function log() { try { console.log.apply(console, ['[SK]'].concat([].slice.call(arguments))); } catch (e) {} }
  function refreshGame() { try { if (window.SKRefresh) window.SKRefresh(); } catch (e) {} }

  /* ---------- 1. tela cheia ---------- */
  var Bars = plugin('SystemBars');
  function hideBars() { try { if (Bars) Bars.hide().catch(function () {}); } catch (e) {} }
  hideBars();

  /* ---------- 2. botão voltar ---------- */
  var App = plugin('App');
  if (App) {
    App.addListener('backButton', function () {
      var handled = false;
      try { handled = window.SKBack ? window.SKBack() : false; } catch (e) {}
      if (!handled) App.minimizeApp().catch(function () { App.exitApp(); });
    });
    // ao voltar para o app, o Android às vezes mostra as barras de novo
    App.addListener('resume', hideBars);
  }

  /* ---------- orientação: deitado só durante a partida ----------
     O app abre seguindo o sensor (menus em pé ou deitados). O jogo chama
     window.SKOrient.set(true) ao começar a partida e set(false) ao voltar
     para os menus (plugin SKOrientation, em OrientationPlugin.java). */
  var Orient = plugin('SKOrientation'), oCur = null;
  window.SKOrient = {
    set: function (lock) {
      if (!Orient || oCur === lock) return;
      oCur = lock;
      var p = lock ? Orient.lockLandscape() : Orient.unlock();
      if (p && p.catch) p.catch(function (e) { oCur = null; log('orientação', e); });
    }
  };

  /* ---------- tela acesa (1.105) ----------
     window.SKAwake.set(true) mantém a tela do celular acesa (a introdução da história usa
     enquanto toca) e set(false) devolve o apagar automático. Mesmo plugin SKOrientation. */
  var aCur = null;
  window.SKAwake = {
    set: function (on) {
      if (!Orient || aCur === on) return;
      aCur = on;
      var p = on ? Orient.keepAwake() : Orient.allowSleep();
      if (p && p.catch) p.catch(function (e) { aCur = null; log('tela acesa', e); });
    }
  };

  /* ---------- 3. anúncios premiados (AdMob) ---------- */
  var AdMob = plugin('AdMob');
  // log dos anúncios: no Logcat, filtre por "SK anúncio" (aparece na tag Capacitor/Console)
  function adLog(what, e) {
    var det = '';
    try { if (e) det = [e.code, e.message || e.errorMessage, e.data && JSON.stringify(e.data)].filter(function (x) { return x != null && x !== ''; }).join(' | '); } catch (x) {}
    try { console.log('[SK anúncio] ' + what + (det ? ': ' + det : '')); } catch (x) {}
  }
  // anúncio premiado de TESTE do Google (um para Android, outro para iPhone)
  var TEST_REWARDED = IOS ? 'ca-app-pub-3940256099942544/1712485313' : 'ca-app-pub-3940256099942544/5224354917';
  var REAL_REWARDED = IOS ? CONFIG.admobRewardedIdIos : CONFIG.admobRewardedId;
  var ad = { loaded: false, loading: false, showing: false, retry: 0 };

  // no modo teste do jogo (menu de teste com senha) usa sempre o anúncio de TESTE do Google,
  // para dar para ver o vídeo mesmo enquanto a conta do AdMob está em análise
  function sandbox() { try { return localStorage.getItem('sk_sandbox') === '1'; } catch (e) { return false; } }
  function isTest() { return !REAL_REWARDED || sandbox(); }
  function adId() { return isTest() ? TEST_REWARDED : REAL_REWARDED; }

  function prepareAd() {
    if (!AdMob || ad.loaded || ad.loading) return;
    ad.loading = true;
    var t0 = Date.now();
    adLog('pedindo vídeo premiado ao Google (' + (isTest() ? 'anúncio de TESTE' : 'anúncio real') + ')');
    var slow = setTimeout(function () { if (ad.loading) adLog('ainda esperando o Google responder (30 s)'); }, 30000);
    AdMob.prepareRewardVideoAd({ adId: adId(), isTesting: isTest() })
      .then(function () { clearTimeout(slow); ad.loaded = true; ad.loading = false; ad.retry = 0; adLog('vídeo premiado carregado em ' + Math.round((Date.now() - t0) / 1000) + ' s; o botão de vídeo já aparece ao morrer'); })
      .catch(function (e) {
        clearTimeout(slow);
        ad.loading = false;
        // tenta de novo com espera crescente (30s, 60s, ... até 5 min)
        ad.retry = Math.min(ad.retry + 1, 10);
        setTimeout(prepareAdWhenIdle, Math.min(30000 * ad.retry, 300000));
        adLog('vídeo premiado não carregou (nova tentativa em ' + Math.min(30 * ad.retry, 300) + ' s)', e);
      });
  }

  // (1.09) nova tentativa de carregar o vídeo só fora da corrida: carregar um anúncio
  // pesa no celular e causava uma travadinha no meio da partida. Espera o menu,
  // a pausa, a tela de "continuar" ou o fim da corrida.
  function prepareAdWhenIdle() {
    var st = 'menu';
    try { st = window.SKGameState ? window.SKGameState() : 'menu'; } catch (e) {}
    if (st === 'play') { setTimeout(prepareAdWhenIdle, 2000); return; }
    prepareAd();
  }

  if (CONFIG.adsEnabled && Cap.isPluginAvailable && !Cap.isPluginAvailable('AdMob')) adLog('plugin AdMob não está no app (falta npm install + npx cap sync android)');
  // iPhone: antes de iniciar o AdMob, a Apple exige perguntar se o jogador deixa rastrear (App Tracking Transparency).
  // A pergunta aparece uma vez só; com "não", os anúncios continuam, só que não personalizados.
  function askTracking() {
    return AdMob.trackingAuthorizationStatus()
      .then(function (r) { if (r && r.status === 'notDetermined') return AdMob.requestTrackingAuthorization(); })
      .catch(function (e) { adLog('pergunta de rastreamento falhou', e); });
  }
  function initAds() {
    return AdMob.initialize({
      // público 13+ na Play Console: os anúncios não são marcados como para crianças.
      // O conteúdo dos anúncios continua limitado a "para todos" (General).
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
      maxAdContentRating: 'General',
      initializeForTesting: isTest()
    });
  }
  if (CONFIG.adsEnabled && AdMob) {
    (IOS ? askTracking().then(initAds) : initAds()).then(function () { adLog('AdMob iniciou' + (isTest() ? ' (modo de teste)' : '')); prepareAd(); })
      .catch(function (e) { adLog('AdMob não iniciou', e); });
    // detalhes do Google quando o vídeo não carrega ou não abre (código do erro do AdMob)
    try {
      AdMob.addListener('onRewardedVideoAdFailedToLoad', function (e) { adLog('Google não entregou vídeo', e); });
      AdMob.addListener('onRewardedVideoAdFailedToShow', function (e) { adLog('vídeo não abriu', e); });
    } catch (e) {}


    // (1.101) vídeo premiado mais à prova de falhas. O prêmio vale se o Google avisar a recompensa por QUALQUER um dos
    // dois caminhos (a resposta do showRewardVideoAd ou o evento onRewardedVideoAdReward), mesmo que o outro se perca
    // enquanto o vídeo cobre a tela. O jogo só volta quando o vídeo fecha. Cada passo vai para o Logcat ("SK anúncio")
    // e o motivo de não dar prêmio fica em window.SKAdsWhy para o jogo mostrar na tela.
    var rewardSeen = 0;
    try { AdMob.addListener('onRewardedVideoAdReward', function (r) { rewardSeen = Date.now(); adLog('Google avisou a recompensa' + (r && r.amount != null ? ' (' + r.amount + ' ' + (r.type || '') + ')' : '')); }); } catch (e) {}
    window.SKAdsWhy = '';
    window.SKAds = {
      ready: function () { return ad.loaded && !ad.showing; },
      show: function () {
        if (!ad.loaded || ad.showing) { window.SKAdsWhy = 'notready'; adLog('toque no vídeo, mas nenhum vídeo estava pronto'); return Promise.resolve(false); }
        ad.showing = true; ad.loaded = false; window.SKAdsWhy = '';
        var t0 = Date.now(), earned = false, opened = false, failCode = '', done;
        var closed = new Promise(function (r) { done = r; });
        var subs = [];
        function on(ev, fn) { try { AdMob.addListener(ev, fn).then(function (h) { subs.push(h); }, function () {}); } catch (e) {} }
        on('onRewardedVideoAdShowed', function () { opened = true; adLog('vídeo abriu na tela'); });
        on('onRewardedVideoAdDismissed', function () { adLog('vídeo fechado'); done(); });
        on('onRewardedVideoAdFailedToShow', function (e) { failCode = 'show'; adLog('vídeo não abriu', e); done(); });
        adLog('mostrando o vídeo premiado');
        return AdMob.showRewardVideoAd()
          .then(function (r) { earned = true; adLog('recompensa ganha' + (r && r.amount != null ? ' (' + r.amount + ')' : '')); },
                function (e) {
                  var c = e && (e.code || e.message) || '';
                  if (/CANCELLED|dismissed/i.test(String(c) + ' ' + (e && e.message || ''))) { adLog('vídeo fechado antes de dar a recompensa', e); done(); }
                  else { failCode = failCode || 'show'; adLog('vídeo não abriu', e); done(); }
                })
          .then(function () {
            // espera o vídeo fechar (no máximo 2 min); se a recompensa já veio, no máximo 4 s depois dela
            return Promise.race([closed, new Promise(function (r) { setTimeout(r, earned ? 4000 : 120000); })]);
          })
          .then(function () { if (!earned) return new Promise(function (r) { setTimeout(r, 500); }); })
          .then(function () {
            subs.forEach(function (h) { try { h.remove(); } catch (e) {} });
            if (!earned && rewardSeen >= t0) { earned = true; adLog('recompensa confirmada pelo evento do Google'); }
            ad.showing = false; hideBars();
            // (1.108) o próximo vídeo só carrega fora da corrida (carregar durante a partida disputava o celular com o jogo)
            setTimeout(prepareAdWhenIdle, 1500);
            window.SKAdsWhy = earned ? '' : failCode ? 'fail' : opened ? 'early' : 'fail';
            adLog(earned ? 'prêmio liberado no jogo' : 'sem prêmio (' + window.SKAdsWhy + ')');
            return earned;
          });
      }
    };
  }

  /* ---------- 4. loja de faíscas vermelhas (Google Play Billing, plugin SKBilling em BillingPlugin.java) ----------
     Como a entrega funciona (cada compra entra uma vez só):
       1. o Google confirma a compra e manda a assinatura; o plugin confere a assinatura com a chave de licença;
       2. o jogo (window.SKRedGrant) soma as vermelhas e salva no save, anotando o código da compra;
       3. só depois disso a compra é "consumida" no Google. Se o app fechar no meio, na próxima abertura a
          compra ainda aparece como não consumida e o jogo entrega (ou só consome, se o código já estava anotado).
     Pagamento pendente (boleto, Pix etc.): nada é entregue até o Google avisar que foi pago.
     Logcat: filtro "SK loja" e "SKBilling". */
  var Billing = plugin('SKBilling');
  var shop = { ready: false, prices: {} };
  function shopLog(what, e) { try { console.log('[SK loja] ' + what + (e ? ': ' + (e.code || '') + ' ' + (e.message || e) : '')); } catch (x) {} }

  // entrega as compras pagas e confere; devolve quantas foram entregues agora
  function deliver(list) {
    var n = 0;
    (list || []).forEach(function (p) {
      if (CONFIG.redPacks.indexOf(p.id) < 0) return;
      if (p.state !== 'purchased') { shopLog('compra ' + p.id + ' ainda pendente'); return; }
      if (!p.verified) { shopLog('assinatura da compra ' + p.id + ' não confere; não entregue'); return; }
      var ok = false, fresh = false;
      try { var r = window.SKRedGrant ? window.SKRedGrant(p.id, p.key, p.qty || 1) : null; ok = !!r; fresh = r === 'new'; } catch (e) { shopLog('erro ao entregar', e); }
      if (!ok) return; // o jogo ainda não abriu: entrega na próxima conferência
      if (fresh) n++;
      Billing.consume({ token: p.token }).then(function (c) { shopLog('compra ' + p.id + (c && c.ok ? ' consumida' : ' não consumida (tenta de novo depois)')); },
        function (e) { shopLog('não consumiu', e); });
    });
    return n;
  }
  function reconcile() {
    if (!shop.ready) return Promise.resolve(0);
    return Billing.owned().then(function (r) { var n = deliver(r && r.purchases); if (n) refreshGame(); return n; },
      function (e) { shopLog('não leu as compras', e); return 0; });
  }

  if (CONFIG.shopEnabled && Billing) {
    Billing.addListener('purchase', function (ev) { if (deliver(ev && ev.purchases)) refreshGame(); });
    // no iPhone o método se chama "start" (o Swift não aceita "init" como nome); faz a mesma coisa
    Billing[IOS ? 'start' : 'init']({ ids: CONFIG.redPacks })
      .then(function (r) {
        (r.products || []).forEach(function (p) { shop.prices[p.id] = p.price; });
        shop.ready = !!r.ok;
        if (!r.keyOk) shopLog('falta a chave de licença (play_license_key em strings.xml): loja escondida');
        else if (!shop.ready) shopLog('nenhum pacote encontrado na Play Console: loja escondida');
        else shopLog('loja pronta com ' + Object.keys(shop.prices).length + ' pacotes');
        refreshGame();
        // entrega compras que ficaram para trás (app fechou no meio, pagamento pendente aprovado)
        setTimeout(reconcile, 2500);
      })
      .catch(function (e) { shopLog('loja não iniciou', e); });
    if (App) App.addListener('resume', function () { setTimeout(reconcile, 800); });

    window.SKShop = {
      ready: function () { return shop.ready; },
      price: function (id) { return shop.prices[id] || null; },
      // devolve { status: 'ok' | 'pending' | 'cancelled' | 'error', got: vermelhas entregues agora }
      buy: function (id) {
        if (!shop.ready) return Promise.resolve({ status: 'error' });
        return Billing.buy({ id: id })
          .then(function (r) {
            var st = r && r.status || 'error';
            if (st === 'owned') return reconcile().then(function (n) { return { status: n ? 'ok' : 'error' }; });
            if (st === 'ok') { var n = deliver(r.purchases); return { status: n ? 'ok' : 'error' }; }
            return { status: st };
          }, function (e) { shopLog('compra não concluída', e); return { status: 'error' }; });
      },
      restore: reconcile
    };
  }
})();
