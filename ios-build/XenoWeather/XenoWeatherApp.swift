import SwiftUI
import WebKit

@main
struct XenoWeatherApp: App {
    var body: some Scene {
        WindowGroup {
            WeatherScreen()
                .ignoresSafeArea()
                .preferredColorScheme(.dark)
        }
    }
}

struct WeatherScreen: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WeatherController { WeatherController() }
    func updateUIViewController(_ controller: WeatherController, context: Context) {}
    static func dismantleUIViewController(_ controller: WeatherController, coordinator: ()) {
        controller.stop()
    }
}

@MainActor
final class WeatherController: UIViewController, WKNavigationDelegate, WKUIDelegate,
                               WKScriptMessageHandlerWithReply {
    private let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web")
    private let location = LocationRequest()
    private let video = VideoImport()
    private let weather = WeatherClient()
    private var browser: WKWebView!
    private var recovering = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.08, green: 0.06, blue: 0.05, alpha: 1)
        guard let scriptURL = Bundle.main.url(forResource: "Bridge", withExtension: "js"),
              let script = try? String(contentsOf: scriptURL, encoding: .utf8), page != nil else {
            let label = UILabel(frame: view.bounds)
            label.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            label.textAlignment = .center
            label.text = "XenoWeather · Missing web resources"
            view.addSubview(label)
            return
        }
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = .audio
        let content = configuration.userContentController
        content.addScriptMessageHandler(self, contentWorld: .page, name: "xeno")
        content.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart,
                                           forMainFrameOnly: true))
        browser = WKWebView(frame: view.bounds, configuration: configuration)
        browser.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        browser.isOpaque = false
        browser.backgroundColor = .clear
        browser.scrollView.contentInsetAdjustmentBehavior = .never
        browser.scrollView.bounces = false
        browser.navigationDelegate = self
        browser.uiDelegate = self
        #if DEBUG
        if #available(iOS 16.4, *) { browser.isInspectable = true }
        #endif
        view.addSubview(browser)
        loadHome()
    }

    private func loadHome() {
        guard let page else { return }
        browser.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    func stop() {
        video.clear()
        location.finish(error: "cancelled")
        browser?.configuration.userContentController.removeScriptMessageHandler(forName: "xeno", contentWorld: .page)
        browser?.stopLoading()
    }

    private func isHome(_ url: URL?) -> Bool {
        guard let url, url.isFileURL, let page else { return false }
        return url.standardizedFileURL.path == page.standardizedFileURL.path
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if action.targetFrame?.isMainFrame == true, isHome(url) {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        if action.navigationType == .linkActivated, action.sourceFrame.isMainFrame,
           let url, url.scheme == "https", url.host != nil {
            UIApplication.shared.open(url)
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        video.clear()
        location.finish(error: "cancelled")
        if recovering { showRetry() } else { recovering = true; loadHome() }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        recovering = false
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { showRetry() }
    }

    private func showRetry() {
        guard presentedViewController == nil else { return }
        let alert = UIAlertController(title: "XenoWeather", message: "无法载入页面 · Could not load page",
                                      preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "重试 · Retry", style: .default) { [weak self] _ in
            self?.loadHome()
        })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard presentedViewController == nil else { return completionHandler(false) }
        let alert = UIAlertController(title: "XenoWeather", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "取消 · Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "确定 · OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.webView === browser, isHome(browser.url),
              let body = message.body as? [String: Any] else { return replyHandler(nil, "Invalid frame") }
        switch body["action"] as? String {
        case "location":
            location.start(reply: replyHandler)
        case "videoStart":
            guard let raw = body["url"] as? String, let url = URL(string: raw),
                  url.scheme == "https", let host = url.host, url.user == nil, url.password == nil,
                  url.port == nil || url.port == 443, presentedViewController == nil else {
                return replyHandler(nil, "url")
            }
            let alert = UIAlertController(title: "导入视频 · Import video", message: host + " · ≤ 80 MB",
                                          preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "取消 · Cancel", style: .cancel) { _ in
                replyHandler(nil, "cancelled")
            })
            alert.addAction(UIAlertAction(title: "下载 · Download", style: .default) { [weak self] _ in
                self?.video.start(url)
                replyHandler(true, nil)
            })
            present(alert, animated: true)
        case "videoNext": video.next(reply: replyHandler)
        case "videoClear":
            video.clear()
            replyHandler(true, nil)
        case "weather":
            guard let value = body["url"] as? String, let url = URL(string: value),
                  WeatherClient.allows(url) else { return replyHandler(nil, "Unsupported weather URL") }
            let timeout = (body["timeout"] as? Double ?? 12000) / 1000
            Task {
                do { replyHandler(try await weather.fetch(url, timeout: timeout), nil) }
                catch { replyHandler(nil, "NetworkError") }
            }
        default: replyHandler(nil, "Unknown action")
        }
    }
}
