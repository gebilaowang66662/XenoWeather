import Foundation

/// This bridge is a weather client, not a general-purpose network proxy.
final class WeatherClient: NSObject, URLSessionTaskDelegate {
    static func allows(_ url: URL) -> Bool {
        guard url.scheme == "https", let host = url.host?.lowercased(),
              url.user == nil, url.password == nil, url.port == nil || url.port == 443 else {
            return false
        }
        switch host {
        case "geocoding-api.open-meteo.com":
            return url.path == "/v1/search"
        case "api.open-meteo.com", "customer-api.open-meteo.com":
            return url.path == "/v1/forecast"
        case "api.openweathermap.org":
            return ["/data/2.5/weather", "/data/2.5/forecast"].contains(url.path)
        case "api.caiyunapp.com":
            return url.path.hasPrefix("/v2.6/")
        default:
            return (host.hasSuffix(".qweather.com") || host.hasSuffix(".qweatherapi.com"))
                && url.path.hasPrefix("/v7/weather/")
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        // Never forward credentials or coordinates to a redirect target.
        completionHandler(nil)
    }

    func fetch(_ url: URL, timeout: Double) async throws -> [String: Any] {
        guard Self.allows(url) else { throw URLError(.unsupportedURL) }
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForResource = min(30, max(3, timeout))
        let session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let (data, response) = try await session.data(from: url)
        guard let http = response as? HTTPURLResponse, data.count <= 4 * 1024 * 1024,
              let body = String(data: data, encoding: .utf8) else {
            throw URLError(.cannotDecodeContentData)
        }
        return ["ok": (200..<300).contains(http.statusCode), "status": http.statusCode, "body": body]
    }
}
