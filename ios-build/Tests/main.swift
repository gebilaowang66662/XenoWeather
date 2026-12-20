import Foundation
import JavaScriptCore

let bundle = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let root = bundle.appendingPathComponent("Web")
func read(_ file: URL) throws -> String { try String(contentsOf: file, encoding: .utf8) }

let allowed = [
    "api.open-meteo.com/v1/forecast", "customer-api.open-meteo.com/v1/forecast",
    "geocoding-api.open-meteo.com/v1/search", "api.caiyunapp.com/v2.6/token/point/weather",
    "example.qweatherapi.com/v7/weather/now", "devapi.qweather.com/v7/weather/15d",
    "api.openweathermap.org/data/2.5/weather", "api.openweathermap.org/data/2.5/forecast"
]
for path in allowed {
    precondition(WeatherClient.allows(URL(string: "https://" + path)!))
}
for value in ["http://api.open-meteo.com/v1/forecast", "file:///tmp/test",
              "https://api.open-meteo.com.evil.example/v1/forecast",
              "https://user@api.open-meteo.com/v1/forecast", "https://api.open-meteo.com:9999/v1/forecast",
              "https://api.open-meteo.com/admin", "https://notqweather.com/v7/weather/now"] {
    precondition(!WeatherClient.allows(URL(string: value)!))
}
print("Weather URL checks passed")

let html = try read(root.appendingPathComponent("index.html"))
let refs = try NSRegularExpression(pattern: #"<(?:script|link)\b[^>]*(?:src|href)="([^"]+)""#)
let context = JSContext()!
context.exceptionHandler = { _, error in
    print("JavaScript error:", error?.toString() ?? "unknown")
    exit(1)
}
context.evaluateScript("""
var window = globalThis;
var document = {addEventListener() {}, documentElement: {lang: 'en'}};
const storage = new Map();
window.localStorage = {setItem: (k,v) => storage.set(k,v), getItem: k => storage.get(k)};
""")
let bridge = bundle.appendingPathComponent("Bridge.js")
context.evaluateScript(try read(bridge), withSourceURL: bridge)
var scriptCount = 0
var cssCount = 0
for match in refs.matches(in: html, range: NSRange(html.startIndex..., in: html)) {
    let path = String(html[Range(match.range(at: 1), in: html)!])
    if path.contains("://") { continue }
    let file = root.appendingPathComponent(path)
    let contents = try read(file)
    if path.hasSuffix(".css") { cssCount += 1 }
    guard path.hasSuffix(".js") else { continue }
    scriptCount += 1
    let source = JSStringCreateWithUTF8CString(contents)!
    defer { JSStringRelease(source) }
    precondition(JSCheckScriptSyntax(context.jsGlobalContextRef, source, nil, 1, nil), path)
    if ["data.js", "bodies.js", "science.js", "store.js", "weather.js"].contains(file.lastPathComponent) {
        context.evaluateScript(contents, withSourceURL: file)
    }
}
precondition(scriptCount > 0 && cssCount > 0)
print("Parsed", scriptCount, "scripts and found", cssCount, "stylesheets")
context.evaluateScript("""
var result = 'Pending';
(async () => {
  const check = (v, message) => { if (!v) throw Error(message); };
  const ids = [...XENO_DATA.locations, ...XENO_BODIES].map(x => x.id);
  check(ids.length === 15 && new Set(ids).size === 15 && ids.every(k => XENO_SCIENCE[k]), 'stations');
  XenoStore.setOrder(ids.slice().reverse());
  check(XenoStore.getOrder()[0] === ids.at(-1), 'ordering');
  XenoStore.saveSettings({language:'en'});
  check(XenoStore.getSettings().language === 'en', 'settings');
  check(Object.keys(XenoWeatherApi.PROVIDERS).length === 4, 'providers');
  const api = window.webkit = {messageHandlers:{xeno:{}}};
  const mock = api.messageHandlers.xeno;
  mock.postMessage = async msg => {
    if (msg.action === 'location') return {lat:1.3, lon:103.8};
    check(msg.url.startsWith('https://api.open-meteo.com/v1/forecast?latitude=1.3000'), 'forecast URL');
    check(msg.action === 'weather' && msg.timeout === 15000, 'weather arguments');
    return {ok:true, status:200, body:JSON.stringify({
      current:{temperature_2m:29, weather_code:0, is_day:1, time:'2026-12-19T10:00'},
      timezone:'Asia/Singapore',
      daily:{time:['2026-12-19'],temperature_2m_max:[31],temperature_2m_min:[25],weather_code:[0]}
    })};
  };
  const {lat,lon} = await xenoIOS.requestLocation();
  const forecast = await XenoWeatherApi.fetchWeather(lat,lon);
  check(forecast.temp === 29 && forecast.daily[0].low === 25, 'forecast response');
  mock.postMessage = async () => ({ok:false, status:429});
  await XenoWeatherApi.fetchWeather(lat,lon).then(() => { throw Error('accepted failure'); },
    e => check(e.message.includes('429'), 'HTTP error'));
  mock.postMessage = async () => { throw Error('denied'); };
  await xenoIOS.requestLocation().then(() => { throw Error('denied location'); },
    e => check(e.message.includes('denied'), 'location error'));
  const calls = [];
  mock.postMessage = async msg => {
    calls.push(msg.action);
    if (msg.action === 'videoNext') throw Error('size');
  };
  await xenoIOS.importVideo('https://example.org/video', () => {}).then(
    () => { throw Error('oversized video'); }, e => check(e.message.includes('80 MB'), 'size error'));
  check(calls.join() === 'videoStart,videoNext,videoClear', 'cleanup');
  result = 'OK';
})().catch(e => { result = String(e); });
""")
let result = context.objectForKeyedSubscript("result")!.toString()!
guard result == "OK" else { print(result); exit(1) }
print("Stations, persistence and mocked WebKit bridge checks passed")
