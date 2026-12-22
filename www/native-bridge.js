/* =====================================================================
   Space Kittens — ponte com o app nativo (Capacitor / Android)
   ---------------------------------------------------------------------
   Só faz alguma coisa dentro do app. No navegador nada aqui roda e o
   jogo funciona igual a antes.

   O que este arquivo liga:
     1. Tela cheia (esconde barra de status e de navegação)
     2. Botão "voltar" do Android (pausa / fecha menus / minimiza)
     3. window.SKAds  → vídeos com recompensa (AdMob)
     4. window.SKShop → loja de fagulhas (Google Play via RevenueCat)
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

    // Temporário: false não inicia a loja, então esta build não mostra
    // a loja de fagulhas. Volte para true quando for usar as compras reais.
    shopEnabled: false,

    // Chave pública do RevenueCat para Android (começa com "goog_").
    // Enquanto estiver vazia, a loja fica escondida (o jogo funciona normal).
    revenueCatAndroidKey: '',

    // Produtos cadastrados no Play Console (mesmos ids do jogo)
    consumables: ['sparks_500', 'sparks_1100', 'sparks_2400', 'sparks_6500',
                  'sparks_14000', 'sparks_30000', 'sparks_80000'],
    nonConsumables: ['no_ads']
  };

  var Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;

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
  var TEST_REWARDED = 'ca-app-pub-3940256099942544/5224354917';
  var ad = { loaded: false, loading: false, showing: false, retry: 0 };

  // no modo teste do jogo (menu de teste com senha) usa sempre o anúncio de TESTE do Google,
  // para dar para ver o vídeo mesmo enquanto a conta do AdMob está em análise
  function sandbox() { try { return localStorage.getItem('sk_sandbox') === '1'; } catch (e) { return false; } }
  function isTest() { return !CONFIG.admobRewardedId || sandbox(); }
  function adId() { return isTest() ? TEST_REWARDED : CONFIG.admobRewardedId; }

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
  if (CONFIG.adsEnabled && AdMob) {
    AdMob.initialize({
      // público 13+ na Play Console: os anúncios não são marcados como para crianças.
      // O conteúdo dos anúncios continua limitado a "para todos" (General).
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
      maxAdContentRating: 'General',
      initializeForTesting: isTest()
    }).then(function () { adLog('AdMob iniciou' + (isTest() ? ' (modo de teste)' : '')); prepareAd(); })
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

  /* ---------- 4. loja (RevenueCat → Google Play Billing) ---------- */
  var Purchases = plugin('Purchases');
  var shop = { ready: false, products: {} };

  function isNonConsumable(id) { return CONFIG.nonConsumables.indexOf(id) >= 0; }

  if (CONFIG.shopEnabled && Purchases && CONFIG.revenueCatAndroidKey) {
    Purchases.configure({ apiKey: CONFIG.revenueCatAndroidKey })
      .then(function () {
        return Purchases.getProducts({
          productIdentifiers: CONFIG.consumables.concat(CONFIG.nonConsumables),
          type: 'NON_SUBSCRIPTION'
        });
      })
      .then(function (r) {
        (r.products || []).forEach(function (p) { shop.products[p.identifier] = p; });
        shop.ready = Object.keys(shop.products).length > 0;
        if (!shop.ready) log('nenhum produto encontrado no RevenueCat');
        refreshGame();
      })
      .catch(function (e) { log('loja não iniciou', e && e.message); });

    window.SKShop = {
      ready: function () { return shop.ready; },
      price: function (id) { var p = shop.products[id]; return p ? p.priceString : null; },
      buy: function (id) {
        var p = shop.products[id];
        if (!p) return Promise.resolve(false);
        return Purchases.purchaseStoreProduct({ product: p })
          .then(function (r) {
            var info = r && r.customerInfo;
            if (isNonConsumable(id)) {
              return !!(info && info.allPurchasedProductIdentifiers &&
                        info.allPurchasedProductIdentifiers.indexOf(id) >= 0) ||
                     (r && r.productIdentifier === id);
            }
            return !!r;
          })
          .catch(function (e) { log('compra não concluída', e && (e.code || e.message)); return false; });
      },
      restore: function () {
        return Purchases.restorePurchases()
          .then(function (r) {
            var ids = (r && r.customerInfo && r.customerInfo.allPurchasedProductIdentifiers) || [];
            return ids.filter(isNonConsumable);
          })
          .catch(function () { return []; });
      }
    };
  }
})();
