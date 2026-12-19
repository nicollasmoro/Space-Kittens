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
    // Temporário: false não inicia o AdMob, então esta build não mostra
    // anúncio de teste. Volte para true quando for usar o bloco real.
    adsEnabled: false,

    // ID do bloco de anúncio "Premiado" (rewarded) do AdMob — NÃO é o App ID.
    // Enquanto estiver vazio, o jogo usa o anúncio de TESTE do Google.
    // Nunca publique na loja com anúncios de teste.
    admobRewardedId: '',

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

  /* ---------- 3. anúncios premiados (AdMob) ---------- */
  var AdMob = plugin('AdMob');
  var TEST_REWARDED = 'ca-app-pub-3940256099942544/5224354917';
  var ad = { loaded: false, loading: false, showing: false, retry: 0 };

  function adId() { return CONFIG.admobRewardedId || TEST_REWARDED; }
  function isTest() { return !CONFIG.admobRewardedId; }

  function prepareAd() {
    if (!AdMob || ad.loaded || ad.loading) return;
    ad.loading = true;
    AdMob.prepareRewardVideoAd({ adId: adId(), isTesting: isTest() })
      .then(function () { ad.loaded = true; ad.loading = false; ad.retry = 0; })
      .catch(function (e) {
        ad.loading = false;
        // tenta de novo com espera crescente (30s, 60s, ... até 5 min)
        ad.retry = Math.min(ad.retry + 1, 10);
        setTimeout(prepareAd, Math.min(30000 * ad.retry, 300000));
        log('anúncio não carregou', e && e.message);
      });
  }

  if (CONFIG.adsEnabled && AdMob) {
    AdMob.initialize({
      // jogo para todas as idades: regras de conteúdo infantil (COPPA / Famílias do Google Play)
      tagForChildDirectedTreatment: true,
      tagForUnderAgeOfConsent: true,
      maxAdContentRating: 'General',
      initializeForTesting: isTest()
    }).then(prepareAd).catch(function (e) { log('AdMob não iniciou', e && e.message); });

    window.SKAds = {
      ready: function () { return ad.loaded && !ad.showing; },
      show: function () {
        if (!ad.loaded || ad.showing) return Promise.resolve(false);
        ad.showing = true; ad.loaded = false;
        var earned = false, done;
        var closed = new Promise(function (r) { done = r; });
        var subs = [];
        // só devolve o controle ao jogo quando o vídeo FECHAR
        AdMob.addListener('onRewardedVideoAdDismissed', function () { done(); })
          .then(function (h) { subs.push(h); });
        AdMob.addListener('onRewardedVideoAdFailedToShow', function () { done(); })
          .then(function (h) { subs.push(h); });
        return AdMob.showRewardVideoAd()
          .then(function () { earned = true; }, function () { earned = false; done(); })
          .then(function () {
            return Promise.race([closed, new Promise(function (r) { setTimeout(r, 120000); })]);
          })
          .then(function () {
            subs.forEach(function (h) { try { h.remove(); } catch (e) {} });
            ad.showing = false; hideBars(); prepareAd();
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
