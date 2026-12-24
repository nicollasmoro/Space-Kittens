package com.nicollasmoro.spacekittens;

import android.os.Bundle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // plugin do próprio app: deixa o jogo travar a tela deitada só durante a partida
        registerPlugin(OrientationPlugin.class);
        // plugin do próprio app: progresso na nuvem do Google Play Games
        registerPlugin(PlayGamesPlugin.class);
        // plugin do próprio app: compras dentro do app (pacotes de faíscas vermelhas, Google Play Billing)
        registerPlugin(BillingPlugin.class);
        super.onCreate(savedInstanceState);
        // na primeira abertura de cada versão nova, limpa o cache do navegador interno
        // (só o cache de arquivos; o save, a nuvem e as compras não são tocados)
        if (getBridge() != null) CacheCleaner.limparSeVersaoNova(this, getBridge().getWebView());
    }

    // Tela cheia de jogo: esconde a barra de status e a de navegação.
    // O jogador pode puxar da borda para ver as barras por um instante; elas somem de novo sozinhas.
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            c.hide(WindowInsetsCompat.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }
    }
}
