package com.nicollasmoro.spacekittens;

import android.util.Base64;
import android.util.Log;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Compras dentro do app pelo Google Play Billing (pacotes de faíscas vermelhas, produtos consumíveis).
 * Usado por www/native-bridge.js (window.SKShop). Sem RevenueCat e sem servidor.
 *
 *   init({ ids: [...], key })  -> { ok, products: [{ id, price }] }
 *   buy({ id })                -> { status: "ok" | "pending" | "cancelled" | "error", purchases: [...] }
 *   owned()                    -> { purchases: [...] }   compras pagas que ainda não foram entregues
 *   consume({ token })         -> { ok }                 depois que o jogo entregou e salvou as faíscas
 *
 * Cada compra vai para o JavaScript como { id, token, key, state, verified }:
 *   state "purchased" = paga (pode entregar); "pending" = esperando pagamento (boleto, Pix etc.)
 *   key   = código curto da compra (SHA-256 do token), para o jogo nunca entregar a mesma compra 2 vezes
 *   verified = a assinatura do Google confere com a chave de licença do app (strings.xml: play_license_key)
 * Compras que chegam com o app aberto (por exemplo um pagamento pendente que foi aprovado) chegam no evento "purchase".
 *
 * Logcat: filtro "SKBilling".
 */
@CapacitorPlugin(name = "SKBilling")
public class BillingPlugin extends Plugin implements PurchasesUpdatedListener {

    private static final String TAG = "SKBilling";
    private BillingClient client;
    private final Map<String, ProductDetails> details = new HashMap<>();
    private PublicKey licenseKey;
    private PluginCall buyCall;

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build();
    }

    /* ---------- conexão com a Play Store (refaz sozinha quando cai) ---------- */
    private interface Ready { void run(boolean ok, String why); }

    private void connect(Ready r) {
        if (client.isReady()) { r.run(true, ""); return; }
        client.startConnection(new BillingClientStateListener() {
            private boolean done = false;
            @Override public void onBillingSetupFinished(BillingResult res) {
                if (done) return; done = true;
                boolean ok = res.getResponseCode() == BillingClient.BillingResponseCode.OK;
                if (!ok) Log.w(TAG, "Play Store não conectou: " + res.getResponseCode() + " " + res.getDebugMessage());
                r.run(ok, ok ? "" : "setup " + res.getResponseCode());
            }
            @Override public void onBillingServiceDisconnected() {
                Log.w(TAG, "Play Store desconectou");
                if (!done) { done = true; r.run(false, "disconnected"); }
            }
        });
    }

    /* ---------- produtos e preços ---------- */
    @PluginMethod
    public void init(PluginCall call) {
        final JSArray ids = call.getArray("ids");
        String key = call.getString("key", "");
        if (key == null || key.isEmpty()) key = getContext().getString(R.string.play_license_key);
        licenseKey = parseKey(key);
        if (licenseKey == null) Log.w(TAG, "chave de licença vazia ou inválida em strings.xml (play_license_key): a loja fica escondida");
        if (ids == null || ids.length() == 0) { call.reject("sem produtos"); return; }
        connect((ok, why) -> {
            if (!ok) { call.reject("Play Store indisponível: " + why, "unavailable"); return; }
            List<QueryProductDetailsParams.Product> list = new ArrayList<>();
            for (int i = 0; i < ids.length(); i++) {
                String id = ids.optString(i, "");
                if (id.isEmpty()) continue;
                list.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
            }
            QueryProductDetailsParams p = QueryProductDetailsParams.newBuilder().setProductList(list).build();
            client.queryProductDetailsAsync(p, (res, result) -> {
                JSObject out = new JSObject();
                JSArray prods = new JSArray();
                if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && result != null) {
                    for (ProductDetails d : result.getProductDetailsList()) {
                        details.put(d.getProductId(), d);
                        ProductDetails.OneTimePurchaseOfferDetails o = d.getOneTimePurchaseOfferDetails();
                        JSObject j = new JSObject();
                        j.put("id", d.getProductId());
                        j.put("price", o != null ? o.getFormattedPrice() : "");
                        prods.put(j);
                    }
                    if (!result.getUnfetchedProductList().isEmpty())
                        Log.w(TAG, result.getUnfetchedProductList().size() + " produto(s) não encontrados na Play Console (confira os IDs e se estão Ativos)");
                } else {
                    Log.w(TAG, "produtos não vieram: " + res.getResponseCode() + " " + res.getDebugMessage());
                }
                out.put("ok", licenseKey != null && prods.length() > 0);
                out.put("keyOk", licenseKey != null);
                out.put("products", prods);
                call.resolve(out);
            });
        });
    }

    /* ---------- comprar ---------- */
    @PluginMethod
    public void buy(PluginCall call) {
        String id = call.getString("id", "");
        final ProductDetails d = details.get(id);
        if (d == null) { call.reject("produto desconhecido: " + id); return; }
        if (buyCall != null) { call.reject("já existe uma compra aberta", "busy"); return; }
        connect((ok, why) -> {
            if (!ok) { call.reject("Play Store indisponível: " + why, "unavailable"); return; }
            List<BillingFlowParams.ProductDetailsParams> l = new ArrayList<>();
            l.add(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build());
            BillingFlowParams fp = BillingFlowParams.newBuilder().setProductDetailsParamsList(l).build();
            buyCall = call;
            getActivity().runOnUiThread(() -> {
                BillingResult r = client.launchBillingFlow(getActivity(), fp);
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    Log.w(TAG, "a janela de compra não abriu: " + r.getResponseCode() + " " + r.getDebugMessage());
                    finishBuy(statusOf(r.getResponseCode()), null);
                }
            });
        });
    }

    @Override
    public void onPurchasesUpdated(BillingResult res, List<Purchase> purchases) {
        int code = res.getResponseCode();
        JSArray arr = toJs(purchases);
        if (buyCall != null) {
            String st = statusOf(code);
            if (code == BillingClient.BillingResponseCode.OK && arr.length() > 0) {
                boolean anyPaid = false;
                for (Purchase p : purchases) if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) anyPaid = true;
                st = anyPaid ? "ok" : "pending";
            }
            finishBuy(st, arr);
        } else if (arr.length() > 0) {
            // compra que terminou com o app aberto, sem a janela de compra (ex.: pagamento pendente aprovado)
            JSObject ev = new JSObject();
            ev.put("purchases", arr);
            notifyListeners("purchase", ev);
        }
    }

    private void finishBuy(String status, JSArray purchases) {
        PluginCall c = buyCall;
        buyCall = null;
        if (c == null) return;
        JSObject r = new JSObject();
        r.put("status", status);
        r.put("purchases", purchases != null ? purchases : new JSArray());
        c.resolve(r);
    }

    private static String statusOf(int code) {
        if (code == BillingClient.BillingResponseCode.OK) return "ok";
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) return "cancelled";
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) return "owned";
        return "error";
    }

    /* ---------- compras pagas e ainda não entregues (abrir o app, voltar ao app) ---------- */
    @PluginMethod
    public void owned(PluginCall call) {
        connect((ok, why) -> {
            if (!ok) { call.reject("Play Store indisponível: " + why, "unavailable"); return; }
            client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (res, list) -> {
                    JSObject r = new JSObject();
                    r.put("purchases", res.getResponseCode() == BillingClient.BillingResponseCode.OK ? toJs(list) : new JSArray());
                    call.resolve(r);
                });
        });
    }

    /* ---------- consumir: só depois de o jogo entregar e salvar ---------- */
    @PluginMethod
    public void consume(PluginCall call) {
        final String token = call.getString("token", "");
        if (token.isEmpty()) { call.reject("sem token"); return; }
        connect((ok, why) -> {
            if (!ok) { call.reject("Play Store indisponível: " + why, "unavailable"); return; }
            client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(), (res, t) -> {
                boolean done = res.getResponseCode() == BillingClient.BillingResponseCode.OK;
                if (!done) Log.w(TAG, "não consumiu: " + res.getResponseCode() + " " + res.getDebugMessage());
                JSObject r = new JSObject();
                r.put("ok", done);
                call.resolve(r);
            });
        });
    }

    /* ---------- conversão e conferência da assinatura ---------- */
    private JSArray toJs(List<Purchase> list) {
        JSArray arr = new JSArray();
        if (list == null) return arr;
        for (Purchase p : list) {
            List<String> prods = p.getProducts();
            for (String id : prods) {
                JSObject j = new JSObject();
                j.put("id", id);
                j.put("token", p.getPurchaseToken());
                j.put("key", shortHash(p.getPurchaseToken()));
                j.put("qty", p.getQuantity());
                j.put("state", p.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "purchased"
                    : p.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "unknown");
                j.put("verified", verify(p.getOriginalJson(), p.getSignature()));
                arr.put(j);
            }
        }
        return arr;
    }

    private static PublicKey parseKey(String b64) {
        try {
            if (b64 == null || b64.trim().isEmpty()) return null;
            byte[] k = Base64.decode(b64.trim(), Base64.DEFAULT);
            return KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(k));
        } catch (Exception e) {
            Log.w(TAG, "chave de licença inválida", e);
            return null;
        }
    }

    private boolean verify(String data, String sig) {
        if (licenseKey == null || data == null || sig == null || sig.isEmpty()) return false;
        try {
            Signature s = Signature.getInstance("SHA1withRSA");
            s.initVerify(licenseKey);
            s.update(data.getBytes(StandardCharsets.UTF_8));
            return s.verify(Base64.decode(sig, Base64.DEFAULT));
        } catch (Exception e) {
            Log.w(TAG, "assinatura não conferiu", e);
            return false;
        }
    }

    private static String shortHash(String token) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 12; i++) sb.append(String.format("%02x", h[i]));
            return sb.toString();
        } catch (Exception e) {
            return String.valueOf(token.hashCode());
        }
    }
}
