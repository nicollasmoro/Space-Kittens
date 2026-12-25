import UIKit
import Capacitor

/**
 * Orientação da tela controlada pelo jogo (usada por www/native-bridge.js), versão iPhone.
 * Mesmos nomes do OrientationPlugin.java do Android:
 *  - lockLandscape / unlock: deitado só durante a partida; nos menus segue o celular;
 *  - keepAwake / allowSleep: mantém a tela acesa enquanto a introdução da história toca.
 */
@objc(SKOrientationPlugin)
public class SKOrientationPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SKOrientationPlugin"
    public let jsName = "SKOrientation"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "lockLandscape", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "keepAwake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "allowSleep", returnType: CAPPluginReturnPromise)
    ]

    @objc func lockLandscape(_ call: CAPPluginCall) { set(call, true) }
    @objc func unlock(_ call: CAPPluginCall) { set(call, false) }
    @objc func keepAwake(_ call: CAPPluginCall) { awake(call, true) }
    @objc func allowSleep(_ call: CAPPluginCall) { awake(call, false) }

    private func set(_ call: CAPPluginCall, _ on: Bool) {
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController as? SKViewController else { call.reject("sem tela"); return }
            vc.setLandscapeOnly(on)
            call.resolve()
        }
    }

    private func awake(_ call: CAPPluginCall, _ on: Bool) {
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
            call.resolve()
        }
    }
}
