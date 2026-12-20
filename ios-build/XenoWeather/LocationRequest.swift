import CoreLocation

@MainActor
final class LocationRequest: NSObject, @preconcurrency CLLocationManagerDelegate {
    typealias Reply = (Any?, String?) -> Void
    private let manager = CLLocationManager()
    private var pending: Reply?
    private var deadline: Task<Void, Never>?

    func start(reply: @escaping Reply) {
        guard pending == nil else { return reply(nil, "busy") }
        pending = reply
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
        manager.delegate = self
        deadline = Task { [weak self] in
            try? await Task.sleep(for: .seconds(30))
            if !Task.isCancelled { self?.finish(error: "timeout") }
        }
        if manager.authorizationStatus == .notDetermined {
            manager.requestWhenInUseAuthorization()
        } else {
            locationManagerDidChangeAuthorization(manager)
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard pending != nil else { return }
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse: manager.requestLocation()
        case .notDetermined: break
        default: finish(error: "denied")
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let fix = locations.last, fix.horizontalAccuracy >= 0,
              CLLocationCoordinate2DIsValid(fix.coordinate) else {
            return finish(error: "unavailable")
        }
        finish(["lat": fix.coordinate.latitude, "lon": fix.coordinate.longitude])
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        finish(error: (error as? CLError)?.code == .denied ? "denied" : "unavailable")
    }

    func finish(_ value: Any? = nil, error: String? = nil) {
        let reply = pending
        pending = nil
        deadline?.cancel()
        manager.stopUpdatingLocation()
        manager.delegate = nil
        reply?(value, error)
    }
}
