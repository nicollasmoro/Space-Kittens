import Foundation
import Capacitor
import StoreKit
import CryptoKit

/**
 * Compras dentro do app no iPhone (pacotes de faíscas vermelhas), com o StoreKit 2 da Apple.
 * Faz o mesmo papel do BillingPlugin.java (Google Play Billing) e responde no mesmo formato,
 * para o www/native-bridge.js tratar as duas lojas igual:
 *
 *   start({ ids })   → { ok, keyOk, products: [{ id, price }] }   (no Android o nome é "init")
 *   buy({ id })      → { status: ok | pending | cancelled | error, purchases }
 *   owned()          → { purchases }  compras pagas que ainda não foram "consumidas"
 *   consume({ token }) → { ok }       marca a compra como entregue (Transaction.finish)
 *   evento "purchase" → { purchases } compras que chegam por fora (pedido aprovado pelos pais, outro aparelho etc.)
 *
 * Cada compra vira { id, token, key, qty, state, verified }. "verified" é a conferência da assinatura
 * da Apple feita pelo próprio StoreKit (o equivalente à chave de licença do Google).
 * Os pacotes precisam existir no App Store Connect como "Consumível", com os mesmos IDs do Android.
 */
@objc(SKBillingPlugin)
public class SKBillingPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SKBillingPlugin"
    public let jsName = "SKBilling"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "owned", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consume", returnType: CAPPluginReturnPromise)
    ]

    private var products: [String: Product] = [:]
    private var updates: Task<Void, Never>?

    override public func load() {
        // compras que terminam fora do botão de comprar (ex.: aprovação pendente que foi aprovada)
        updates = Task.detached { [weak self] in
            for await result in StoreKit.Transaction.updates {
                guard let self = self else { return }
                self.notifyListeners("purchase", data: ["purchases": [SKBillingPlugin.toJs(result)]])
            }
        }
    }

    deinit { updates?.cancel() }

    @objc func start(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task { @MainActor in
            do {
                let list = try await Product.products(for: ids)
                var out: [[String: Any]] = []
                for p in list where p.type == .consumable {
                    self.products[p.id] = p
                    out.append(["id": p.id, "price": p.displayPrice])
                }
                call.resolve(["ok": !out.isEmpty && AppStore.canMakePayments, "keyOk": true, "products": out])
            } catch {
                call.resolve(["ok": false, "keyOk": true, "products": [], "error": error.localizedDescription])
            }
        }
    }

    @objc func buy(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.resolve(["status": "error", "purchases": []]); return }
        Task { @MainActor in
            guard let product = self.products[id] else { call.resolve(["status": "error", "purchases": []]); return }
            do {
                switch try await product.purchase() {
                case .success(let verification):
                    call.resolve(["status": "ok", "purchases": [SKBillingPlugin.toJs(verification)]])
                case .pending:
                    call.resolve(["status": "pending", "purchases": []])
                case .userCancelled:
                    call.resolve(["status": "cancelled", "purchases": []])
                @unknown default:
                    call.resolve(["status": "error", "purchases": []])
                }
            } catch {
                call.resolve(["status": "error", "purchases": [], "error": error.localizedDescription])
            }
        }
    }

    @objc func owned(_ call: CAPPluginCall) {
        Task {
            var out: [[String: Any]] = []
            for await result in StoreKit.Transaction.unfinished {
                if case .verified(let t) = result, t.revocationDate != nil {
                    await t.finish() // compra devolvida (reembolso): não entrega e tira da fila
                    continue
                }
                out.append(SKBillingPlugin.toJs(result))
            }
            call.resolve(["purchases": out])
        }
    }

    @objc func consume(_ call: CAPPluginCall) {
        let token = call.getString("token") ?? ""
        Task {
            var done = false
            for await result in StoreKit.Transaction.unfinished {
                if case .verified(let t) = result, String(t.id) == token {
                    await t.finish()
                    done = true
                }
            }
            call.resolve(["ok": done])
        }
    }

    private static func toJs(_ result: VerificationResult<StoreKit.Transaction>) -> [String: Any] {
        let t: StoreKit.Transaction
        var verified = false
        switch result {
        case .verified(let tx): t = tx; verified = true
        case .unverified(let tx, _): t = tx
        }
        let token = String(t.id)
        return [
            "id": t.productID,
            "token": token,
            "key": shortHash("ios:" + token),
            "qty": t.purchasedQuantity,
            "state": t.revocationDate == nil ? "purchased" : "revoked",
            "verified": verified
        ]
    }

    /// Código curto e fixo de cada compra (o jogo anota para não entregar a mesma compra duas vezes).
    private static func shortHash(_ s: String) -> String {
        let h = SHA256.hash(data: Data(s.utf8))
        return h.prefix(12).map { String(format: "%02x", $0) }.joined()
    }
}
