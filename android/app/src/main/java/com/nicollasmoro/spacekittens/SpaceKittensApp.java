package com.nicollasmoro.spacekittens;

import android.app.Application;
import android.util.Log;
import com.google.android.gms.games.PlayGamesSdk;

/**
 * Classe do app (roda antes de qualquer tela).
 * O Google pede para iniciar o Play Games Services aqui, toda vez que o app abre.
 *
 * Só inicia se o ID do projeto do Play Games já foi colocado em
 * res/values/strings.xml (game_services_project_id). Enquanto estiver o
 * valor de exemplo (0000000000), o jogo funciona normal, só sem a nuvem.
 */
public class SpaceKittensApp extends Application {

    /** true quando o Play Games Services foi iniciado (o ID está configurado). */
    static boolean playGamesReady = false;

    @Override
    public void onCreate() {
        super.onCreate();
        String id = getString(R.string.game_services_project_id).trim();
        if (!id.matches("\\d{6,}") || id.matches("0+")) {
            Log.i("SKPlayGames", "ID do Play Games não configurado: nuvem desligada");
            return;
        }
        try {
            PlayGamesSdk.initialize(this);
            playGamesReady = true;
        } catch (Throwable t) {
            Log.w("SKPlayGames", "Play Games não iniciou", t);
        }
    }
}
