import UIKit
import WebKit
import Capacitor

/**
 * Tela principal do app no iPhone (troca o CAPBridgeViewController padrão do Capacitor).
 * Faz no iOS o que a MainActivity.java faz no Android:
 *  - registra os plugins próprios do jogo (girar a tela, compras e save no iCloud);
 *  - tela cheia de jogo: sem barra de status e com a barrinha de "voltar para a tela inicial" discreta;
 *  - deixa o jogo travar a tela deitada só durante a partida (SKOrientation);
 *  - na primeira abertura de cada versão nova, limpa o cache de arquivos do navegador interno
 *    (o save, o iCloud e as compras não são tocados).
 */
class SKViewController: CAPBridgeViewController {

    /// true enquanto a partida exige a tela deitada (o plugin SKOrientation muda isto).
    var landscapeOnly = false

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SKOrientationPlugin())
        bridge?.registerPluginInstance(SKBillingPlugin())
        bridge?.registerPluginInstance(SKICloudPlugin())
        limparCacheSeVersaoNova()
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        return landscapeOnly ? .landscape : super.supportedInterfaceOrientations
    }

    override var prefersHomeIndicatorAutoHidden: Bool { return true }

    // um deslize na borda de baixo não sai do jogo de primeira (o jogador desliza de novo para sair)
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { return .bottom }

    /// Chamado pelo plugin SKOrientation. Gira a tela na hora quando precisa.
    func setLandscapeOnly(_ on: Bool) {
        landscapeOnly = on
        if #available(iOS 16.0, *) {
            setNeedsUpdateOfSupportedInterfaceOrientations()
            if on, let scene = view.window?.windowScene {
                scene.requestGeometryUpdate(.iOS(interfaceOrientations: .landscape)) { _ in }
            }
        } else {
            UIViewController.attemptRotationToDeviceOrientation()
        }
    }

    /// Mesmo papel do CacheCleaner.java: só o cache de arquivos, uma vez por versão (CFBundleVersion).
    private func limparCacheSeVersaoNova() {
        let versao = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""
        let chave = "sk_cache_limpo_na_versao"
        let prefs = UserDefaults.standard
        if versao.isEmpty || prefs.string(forKey: chave) == versao { return }
        let tipos: Set<String> = [WKWebsiteDataTypeDiskCache, WKWebsiteDataTypeMemoryCache]
        WKWebsiteDataStore.default().removeData(ofTypes: tipos, modifiedSince: Date(timeIntervalSince1970: 0)) {
            prefs.set(versao, forKey: chave)
        }
    }
}
