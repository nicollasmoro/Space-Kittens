package com.nicollasmoro.spacekittens;

import android.app.Activity;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * Progresso na nuvem com o Google Play Games (Saved Games / Snapshots, PGS v2).
 * Usado por www/cloud-save.js. O jogo guarda um único save chamado "progresso".
 *
 *   status()  -> { available, signedIn, name }
 *   signIn()  -> o mesmo, depois de pedir o login do Play Games
 *   load()    -> { found, data, progress }
 *   save({ data, progress, description }) -> { ok }
 *
 * "progress" é o número de corridas jogadas. Quando dois celulares salvam sem
 * internet e o Google acha duas versões, fica a de maior progresso
 * (empate: a mais recente). O JavaScript ainda junta a nuvem com o save local,
 * então o jogador não perde estrelas, recordes nem habilidades.
 */
@CapacitorPlugin(name = "SKPlayGames")
public class PlayGamesPlugin extends Plugin {

    private static final String SAVE_NAME = "progresso";
    private static final int MAX_CONFLICT_RETRIES = 5;
    private static final int MAX_BYTES = 3 * 1024 * 1024; // limite do Google por save

    @PluginMethod
    public void status(PluginCall call) {
        if (!SpaceKittensApp.playGamesReady) { notAvailable(call); return; }
        Activity a = getActivity();
        PlayGames.getGamesSignInClient(a).isAuthenticated().addOnCompleteListener(t ->
            answerWithPlayer(call, t.isSuccessful() && t.getResult() != null && t.getResult().isAuthenticated(), codeOf(t.getException())));
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        if (!SpaceKittensApp.playGamesReady) { notAvailable(call); return; }
        Activity a = getActivity();
        PlayGames.getGamesSignInClient(a).signIn().addOnCompleteListener(t -> {
            boolean ok = t.isSuccessful() && t.getResult() != null && t.getResult().isAuthenticated();
            // aparece no Logcat do Android Studio (filtro: SKPlayGames)
            Log.w("SKPlayGames", "signIn: ok=" + ok + " sucesso=" + t.isSuccessful(), t.getException());
            answerWithPlayer(call, ok, codeOf(t.getException()));
        });
    }

    @PluginMethod
    public void load(PluginCall call) {
        if (!SpaceKittensApp.playGamesReady) { call.reject("Play Games não configurado", "unavailable"); return; }
        final SnapshotsClient sc = PlayGames.getSnapshotsClient(getActivity());
        sc.open(SAVE_NAME, true, SnapshotsClient.RESOLUTION_POLICY_HIGHEST_PROGRESS)
            .continueWithTask(t -> resolve(sc, t.getResult(), 0))
            .addOnCompleteListener(t -> {
                if (!t.isSuccessful() || t.getResult() == null) { fail(call, t.getException()); return; }
                Snapshot s = t.getResult();
                try {
                    byte[] b = s.getSnapshotContents().readFully();
                    JSObject r = new JSObject();
                    r.put("found", b != null && b.length > 0);
                    r.put("data", b == null ? "" : new String(b, StandardCharsets.UTF_8));
                    r.put("progress", s.getMetadata().getProgressValue());
                    call.resolve(r);
                } catch (IOException e) {
                    fail(call, e);
                } finally {
                    sc.discardAndClose(s);
                }
            });
    }

    @PluginMethod
    public void save(PluginCall call) {
        if (!SpaceKittensApp.playGamesReady) { call.reject("Play Games não configurado", "unavailable"); return; }
        String data = call.getString("data");
        if (data == null) { call.reject("sem dados", "nodata"); return; }
        final byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_BYTES) { call.reject("save grande demais", "toobig"); return; }
        long prog = 0L; // vem como texto do JavaScript (número de corridas)
        try { prog = Math.max(0L, Long.parseLong(String.valueOf(call.getString("progress", "0")))); } catch (NumberFormatException ignored) {}
        final long progress = prog;
        String d = call.getString("description");
        final String desc = d == null ? "Space Kittens" : d;

        final SnapshotsClient sc = PlayGames.getSnapshotsClient(getActivity());
        sc.open(SAVE_NAME, true, SnapshotsClient.RESOLUTION_POLICY_HIGHEST_PROGRESS)
            .continueWithTask(t -> resolve(sc, t.getResult(), 0))
            .continueWithTask(t -> {
                Snapshot s = t.getResult();
                s.getSnapshotContents().writeBytes(bytes);
                SnapshotMetadataChange change = new SnapshotMetadataChange.Builder()
                    .setDescription(desc)
                    .setProgressValue(progress)
                    .build();
                return sc.commitAndClose(s, change);
            })
            .addOnCompleteListener(t -> {
                if (!t.isSuccessful()) { fail(call, t.getException()); return; }
                JSObject r = new JSObject();
                r.put("ok", true);
                call.resolve(r);
            });
    }

    /** Se o Google achar duas versões do save, fica a de maior progresso (empate: a mais recente). */
    private Task<Snapshot> resolve(SnapshotsClient sc, SnapshotsClient.DataOrConflict<Snapshot> r, int tries) {
        if (!r.isConflict()) return Tasks.forResult(r.getData());
        if (tries >= MAX_CONFLICT_RETRIES) return Tasks.forException(new Exception("conflito de save sem solução"));
        SnapshotsClient.SnapshotConflict c = r.getConflict();
        Snapshot a = c.getSnapshot();
        Snapshot b = c.getConflictingSnapshot();
        Snapshot pick = better(a, b);
        return sc.resolveConflict(c.getConflictId(), pick)
            .continueWithTask(t -> resolve(sc, t.getResult(), tries + 1));
    }

    private static Snapshot better(Snapshot a, Snapshot b) {
        long pa = a.getMetadata().getProgressValue(), pb = b.getMetadata().getProgressValue();
        if (pa != pb) return pa > pb ? a : b;
        return a.getMetadata().getLastModifiedTimestamp() >= b.getMetadata().getLastModifiedTimestamp() ? a : b;
    }

    private void answerWithPlayer(PluginCall call, boolean signedIn, String error) {
        final JSObject r = new JSObject();
        r.put("available", true);
        r.put("signedIn", signedIn);
        // código do erro do Google, quando houver (aparece nos Ajustes para achar a causa)
        if (!signedIn && error != null) r.put("error", error);
        if (!signedIn) { call.resolve(r); return; }
        PlayGames.getPlayersClient(getActivity()).getCurrentPlayer().addOnCompleteListener(t -> {
            if (t.isSuccessful() && t.getResult() != null) r.put("name", t.getResult().getDisplayName());
            call.resolve(r);
        });
    }

    private static void notAvailable(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", false);
        r.put("signedIn", false);
        call.resolve(r);
    }

    /** Código numérico do erro do Google (ex.: 10 = credencial ou SHA-1), ou null. */
    private static String codeOf(Exception e) {
        if (e instanceof ApiException) return String.valueOf(((ApiException) e).getStatusCode());
        if (e != null && e.getCause() instanceof ApiException) return String.valueOf(((ApiException) e.getCause()).getStatusCode());
        return e == null ? null : "error";
    }

    private static void fail(PluginCall call, Exception e) {
        String c = codeOf(e);
        String code = c == null ? "error" : c;
        call.reject(e == null ? "erro do Play Games" : String.valueOf(e.getMessage()), code, e);
    }
}
