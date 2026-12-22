package com.nicollasmoro.spacekittens;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Orientação da tela controlada pelo jogo (usada por www/native-bridge.js).
 * Nos menus a tela segue o sensor do celular (respeitando a trava de rotação do Android);
 * durante a partida ela fica deitada (as duas posições deitadas valem).
 * (1.105) keepAwake/allowSleep: mantêm a tela acesa enquanto a introdução da história toca,
 * porque o jogador só assiste e o Android apagaria a tela por falta de toque.
 */
@CapacitorPlugin(name = "SKOrientation")
public class OrientationPlugin extends Plugin {

    @PluginMethod
    public void lockLandscape(PluginCall call) {
        set(call, ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        set(call, ActivityInfo.SCREEN_ORIENTATION_FULL_USER);
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        awake(call, true);
    }

    @PluginMethod
    public void allowSleep(PluginCall call) {
        awake(call, false);
    }

    private void awake(PluginCall call, boolean on) {
        Activity a = getActivity();
        if (a == null) { call.reject("sem activity"); return; }
        a.runOnUiThread(() -> {
            if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    private void set(PluginCall call, int orientation) {
        Activity a = getActivity();
        if (a == null) { call.reject("sem activity"); return; }
        a.runOnUiThread(() -> {
            a.setRequestedOrientation(orientation);
            call.resolve();
        });
    }
}
