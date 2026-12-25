import Foundation
import Capacitor

/**
 * Progresso na nuvem no iPhone, guardado no iCloud da pessoa (armazenamento chave-valor do iCloud).
 * Faz o mesmo papel do PlayGamesPlugin.java e responde no mesmo formato, para o www/cloud-save.js:
 *
 *   status() / signIn() → { available, signedIn, name }   (não tem tela de login: vale o iCloud do iPhone)
 *   load()              → { found, data }
 *   save({ data })      → { ok }
 *   evento "changed"    → o iCloud trouxe uma versão mais nova (de outro aparelho ou do primeiro download)
 *
 * O save vai comprimido (zlib). O limite da Apple é 1 MB no total para este tipo de armazenamento.
 */
@objc(SKICloudPlugin)
public class SKICloudPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SKICloudPlugin"
    public let jsName = "SKICloud"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise)
    ]

    private let store = NSUbiquitousKeyValueStore.default
    private let key = "sk_save_v1"
    private let maxBytes = 900 * 1024 // abaixo do limite de 1 MB da Apple
    private var heardFromICloud = false

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(changedExternally(_:)),
            name: NSUbiquitousKeyValueStore.didChangeExternallyNotification, object: store)
        store.synchronize()
    }

    @objc private func changedExternally(_ note: Notification) {
        heardFromICloud = true
        let reason = (note.userInfo?[NSUbiquitousKeyValueStoreChangeReasonKey] as? Int) ?? -1
        notifyListeners("changed", data: ["reason": reason])
    }

    private var iCloudOn: Bool { return FileManager.default.ubiquityIdentityToken != nil }

    private func statusObj() -> [String: Any] {
        var r: [String: Any] = ["available": true, "signedIn": iCloudOn, "name": ""]
        if !iCloudOn { r["error"] = "icloud_off" }
        return r
    }

    @objc func status(_ call: CAPPluginCall) { call.resolve(statusObj()) }

    @objc func signIn(_ call: CAPPluginCall) {
        store.synchronize()
        call.resolve(statusObj())
    }

    @objc func load(_ call: CAPPluginCall) {
        guard iCloudOn else { call.reject("iCloud desligado", "4"); return }
        store.synchronize()
        // num iPhone novo o primeiro download do iCloud pode demorar: espera até 6 s antes de dizer "vazio"
        waitForData(tries: 12) { [weak self] in
            guard let self = self else { return }
            guard let packed = self.store.data(forKey: self.key), let raw = SKICloudPlugin.unpack(packed),
                  let text = String(data: raw, encoding: .utf8) else {
                call.resolve(["found": false, "data": ""])
                return
            }
            call.resolve(["found": true, "data": text])
        }
    }

    private func waitForData(tries: Int, _ done: @escaping () -> Void) {
        if tries <= 0 || heardFromICloud || store.data(forKey: key) != nil { done(); return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.waitForData(tries: tries - 1, done) }
    }

    @objc func save(_ call: CAPPluginCall) {
        guard iCloudOn else { call.reject("iCloud desligado", "4"); return }
        guard let text = call.getString("data") else { call.reject("sem dados", "nodata"); return }
        guard let packed = SKICloudPlugin.pack(Data(text.utf8)) else { call.reject("não comprimiu", "error"); return }
        if packed.count > maxBytes { call.reject("save grande demais", "toobig"); return }
        store.set(packed, forKey: key)
        store.set(call.getString("progress") ?? "", forKey: "sk_progress")
        store.synchronize()
        call.resolve(["ok": true])
    }

    private static func pack(_ d: Data) -> Data? { return try? (d as NSData).compressed(using: .zlib) as Data }
    private static func unpack(_ d: Data) -> Data? { return try? (d as NSData).decompressed(using: .zlib) as Data }
}
