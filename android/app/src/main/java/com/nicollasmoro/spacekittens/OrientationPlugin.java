package com.nicollasmoro.spacekittens;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Orientação da tela controlada pelo jogo (usada por www/native-bridge.js).
 * Nos menus a tela segue o sensor do celular (respeitando a trava de rotação do Android);
 * durante a partida ela fica deitada (as duas posições deitadas valem).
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

    private void set(PluginCall call, int orientation) {
        Activity a = getActivity();
        if (a == null) { call.reject("sem activity"); return; }
        a.runOnUiThread(() -> {
            a.setRequestedOrientation(orientation);
            call.resolve();
        });
    }
}
