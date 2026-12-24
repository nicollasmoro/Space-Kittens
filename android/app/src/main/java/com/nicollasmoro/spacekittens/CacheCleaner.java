package com.nicollasmoro.spacekittens;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import android.webkit.WebView;
import androidx.core.content.pm.PackageInfoCompat;

/**
 * Limpa o cache do navegador interno (WebView) UMA vez, na primeira abertura
 * de cada versão nova do jogo. Assim, depois de atualizar, o jogo não mostra
 * imagem ou som antigo guardado no cache.
 *
 * O que é apagado: só o cache de arquivos do navegador (WebView.clearCache).
 * O que NÃO é apagado: o save do jogo (armazenamento local do navegador:
 * recordes, faíscas, faíscas vermelhas, Coleção, ajustes), o save na nuvem do
 * Play Games e as compras do Google Play. Nada disso fica no cache.
 *
 * Para saber se a versão é nova, o app guarda o número da versão (versionCode)
 * da última limpeza num arquivo de preferências só dele ("sk_cache").
 */
final class CacheCleaner {

    private static final String TAG = "SKCache";
    private static final String PREFS = "sk_cache";
    private static final String KEY = "limpo_na_versao";

    private CacheCleaner() {}

    /** true quando a versão aberta agora é diferente da última que limpou o cache. */
    static boolean precisaLimpar(long ultimaLimpa, long versaoAtual) {
        return versaoAtual > 0 && ultimaLimpa != versaoAtual;
    }

    /** Chamar depois que o navegador do jogo foi criado. Não faz nada se esta versão já limpou. */
    static void limparSeVersaoNova(Context ctx, WebView webView) {
        if (ctx == null || webView == null) return;
        try {
            long versaoAtual = PackageInfoCompat.getLongVersionCode(
                ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0));
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            long ultimaLimpa = prefs.getLong(KEY, -1L);
            if (!precisaLimpar(ultimaLimpa, versaoAtual)) return;

            // Só o cache de arquivos do navegador. Não mexe no armazenamento local,
            // no banco do navegador, nos cookies nem em nada do Play Games ou do Play Billing.
            webView.clearCache(true);

            prefs.edit().putLong(KEY, versaoAtual).apply();
            Log.i(TAG, "Cache do navegador limpo na versão " + versaoAtual);
        } catch (Throwable t) {
            // Se algo falhar, o jogo abre normal; tenta de novo na próxima abertura.
            Log.w(TAG, "Não limpou o cache", t);
        }
    }
}
