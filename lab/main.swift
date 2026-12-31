import Foundation

final class Lanes: NSObject, URLSessionDownloadDelegate {
  let lock = NSLock()
  var started = Set<Int>(), bytes = [Int: Int64](), ended = 0
  var onFirst: ((Int) -> Void)?
  let done = DispatchSemaphore(value: 0)
  func lane(_ t: URLSessionTask) -> Int { Int(t.taskDescription ?? "0")! }
  func urlSession(_: URLSession, downloadTask t: URLSessionDownloadTask, didWriteData _: Int64, totalBytesWritten w: Int64, totalBytesExpectedToWrite _: Int64) {
    let n = lane(t)
    let first = lock.withLock { () -> Bool in bytes[n] = w; return started.insert(n).inserted }
    if first { onFirst?(n) }
  }
  func urlSession(_: URLSession, downloadTask t: URLSessionDownloadTask, didFinishDownloadingTo at: URL) {
    let size = (try? FileManager.default.attributesOfItem(atPath: at.path)[.size] as? Int) ?? 0
    let code = (t.response as? HTTPURLResponse)?.statusCode ?? 0
    if size != 6_000_000 { print("  WRONG lane \(lane(t)) \(size) bytes, \(code)") }
  }
  func urlSession(_: URLSession, task t: URLSessionTask, didCompleteWithError e: Error?) {
    if let e = e as NSError? { if e.code == NSURLErrorCancelled { return }; print("  FAILED lane \(lane(t)) \(e.code) \(e.localizedDescription)") }
    done.signal()
  }
}

func config(_ kind: String) -> URLSessionConfiguration {
  let c: URLSessionConfiguration = kind == "background" ? .background(withIdentifier: "lab.\(UUID().uuidString)") : .default
  c.isDiscretionary = false
  c.urlCache = nil
  c.httpMaximumConnectionsPerHost = 4
  return c
}

func ask(_ name: String, _ lane: Int, _ how: String) -> URLRequest {
  var r = URLRequest(url: URL(string: "https://localhost:8443/f?case=\(name)&lane=\(lane)&how=\(how)")!)
  r.setValue("Bearer kept", forHTTPHeaderField: "Authorization")
  return r
}

func run(_ name: String, _ kind: String, how: String, inTurn: Bool, lanes: Int = 4, moved: Bool = false, back: Bool = false, apart: Bool = false) {
  print("== \(name): \(kind), how \(how), in turn \(inTurn), moved \(moved), a session each \(apart)")
  let lanesOf = Lanes()
  var sessions = [URLSession(configuration: config(kind), delegate: lanesOf, delegateQueue: nil)]
  if apart { for _ in 1..<lanes { sessions.append(URLSession(configuration: config(kind), delegate: lanesOf, delegateQueue: nil)) } }
  let begun = Date()
  var tasks = [Int: URLSessionDownloadTask]()
  let lock = NSLock()
  func start(_ n: Int) {
    let t = sessions[apart ? n : 0].downloadTask(with: ask(name, n, how)); t.taskDescription = "\(n)"
    lock.withLock { tasks[n] = t }
    t.resume()
  }
  if inTurn {
    lanesOf.onFirst = { n in if n + 1 < lanes && lock.withLock({ tasks[n + 1] == nil }) { start(n + 1) } }
    start(0)
  } else { for n in 0..<lanes { start(n) } }
  if moved {
    Thread.sleep(forTimeInterval: 1.5)
    let other = URLSession(configuration: config(back ? "background" : "default"), delegate: lanesOf, delegateQueue: nil)
    sessions.append(other)
    for (n, t) in lock.withLock({ tasks }) {
      t.cancel(byProducingResumeData: { data in
        guard let data else { print("  NO RESUME DATA \(n)"); return }
        let next = other.downloadTask(withResumeData: data); next.taskDescription = "\(n)"; next.resume()
      })
    }
  }
  for _ in 0..<lanes { if lanesOf.done.wait(timeout: .now() + 30) == .timedOut { print("  TIMED OUT") ; break } }
  print(String(format: "  took %.1f s for %d x 6 MB, 2 MB/s a connection", -begun.timeIntervalSinceNow, lanes))
  let after = DispatchSemaphore(value: 0)
  if kind == "default" { sessions[0].dataTask(with: ask(name, 9, "")) { d, _, e in print("  a plain one after: \(d?.count ?? 0) \(e?.localizedDescription ?? "")"); after.signal() }.resume(); _ = after.wait(timeout: .now() + 20) }
  for s in sessions { s.invalidateAndCancel() }
  Thread.sleep(forTimeInterval: 1)
}
setvbuf(stdout, nil, _IOLBF, 0)
run("A", "default", how: "old+open+star", inTurn: false, moved: true)
run("B", "default", how: "old+open+huge", inTurn: false, moved: true)
run("C", "default", how: "old", inTurn: false, moved: true)
run("D", "background", how: "old+open+huge", inTurn: false, moved: true, back: true)
run("E", "background", how: "old+open+star", inTurn: false, moved: true, back: true)
