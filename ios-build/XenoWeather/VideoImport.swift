import Foundation

/// One foreground import at a time. Expose only the current download, never a
/// path supplied by JavaScript. The existing media store owns the final file.
@MainActor
final class VideoImport: NSObject, @preconcurrency URLSessionDownloadDelegate {
    private let limit: Int64 = 80 * 1024 * 1024
    private var session: URLSession?
    private var task: URLSessionDownloadTask?
    private var file: FileHandle?
    private var mime = ""
    private var failure: String?
    private var expiration: Task<Void, Never>?

    func start(_ url: URL) {
        clear()
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForResource = 180
        let client = URLSession(configuration: config, delegate: self, delegateQueue: .main)
        session = client
        task = client.downloadTask(with: url)
        task?.resume()
        expiration = Task { [weak self] in
            try? await Task.sleep(for: .seconds(300))
            if !Task.isCancelled { self?.clear() }
        }
    }

    func clear() {
        expiration?.cancel()
        session?.invalidateAndCancel()
        session = nil
        task = nil
        try? file?.close()
        file = nil
        failure = nil
    }

    func next(reply: (Any?, String?) -> Void) {
        if let failure { return reply(nil, failure) }
        guard let task else { return reply(nil, "cancelled") }
        if let file {
            do {
                let data = try file.read(upToCount: 384 * 1024)
                reply(["chunk": data?.base64EncodedString() ?? "", "type": mime], nil)
            } catch { reply(nil, "read") }
        } else {
            reply(["received": task.countOfBytesReceived, "total": task.countOfBytesExpectedToReceive], nil)
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        // The user approved the displayed host only.
        completionHandler(nil)
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask,
                    didWriteData bytesWritten: Int64, totalBytesWritten: Int64,
                    totalBytesExpectedToWrite: Int64) {
        guard task === downloadTask else { return }
        if max(totalBytesWritten, totalBytesExpectedToWrite) > limit {
            failure = "size"
            downloadTask.cancel()
        }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask,
                    didFinishDownloadingTo url: URL) {
        guard task === downloadTask else { return }
        guard let response = downloadTask.response as? HTTPURLResponse, response.statusCode == 200,
              let type = response.mimeType, type.hasPrefix("video/") else {
            failure = "format"
            return
        }
        guard let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize,
              size > 0, size <= limit else { failure = "size"; return }
        // URLSession unlinks the temporary file after this callback. The open
        // descriptor keeps it readable until the bridge finishes or cancels.
        mime = type
        file = try? FileHandle(forReadingFrom: url)
        if file == nil { failure = "read" }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard task === self.task, failure == nil else { return }
        if error != nil || file == nil { failure = "download" }
    }
}
