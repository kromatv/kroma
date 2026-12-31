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
    if size != 12_000_000 { print("  WRONG lane \(lane(t)) \(size) bytes, \(code)") }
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

func ask(_ name: String, _ lane: Int, _ retire: Bool) -> URLRequest {
  URLRequest(url: URL(string: "https://localhost:8443/f?case=\(name)&lane=\(lane)\(retire ? "&retire=1" : "")")!)
}

func run(_ name: String, _ kind: String, retire: Bool, inTurn: Bool, lanes: Int = 4, moved: Bool = false, apart: Bool = false) {
  print("== \(name): \(kind), retire \(retire), in turn \(inTurn), moved \(moved), a session each \(apart)")
  let lanesOf = Lanes()
  var sessions = [URLSession(configuration: config(kind), delegate: lanesOf, delegateQueue: nil)]
  if apart { for _ in 1..<lanes { sessions.append(URLSession(configuration: config(kind), delegate: lanesOf, delegateQueue: nil)) } }
  let begun = Date()
  var tasks = [Int: URLSessionDownloadTask]()
  let lock = NSLock()
  func start(_ n: Int) {
    let t = sessions[apart ? n : 0].downloadTask(with: ask(name, n, retire)); t.taskDescription = "\(n)"
    lock.withLock { tasks[n] = t }
    t.resume()
  }
  if inTurn {
    lanesOf.onFirst = { n in if n + 1 < lanes && lock.withLock({ tasks[n + 1] == nil }) { start(n + 1) } }
    start(0)
  } else { for n in 0..<lanes { start(n) } }
  if moved {
    Thread.sleep(forTimeInterval: 2.5)
    let other = URLSession(configuration: config("background"), delegate: lanesOf, delegateQueue: nil)
    sessions.append(other)
    for (n, t) in lock.withLock({ tasks }) {
      t.cancel(byProducingResumeData: { data in
        guard let data else { print("  NO RESUME DATA \(n)"); return }
        let next = other.downloadTask(withResumeData: data); next.taskDescription = "\(n)"; next.resume()
      })
    }
  }
  for _ in 0..<lanes { if lanesOf.done.wait(timeout: .now() + 60) == .timedOut { print("  TIMED OUT") ; break } }
  print(String(format: "  took %.1f s for %d x 12 MB, 2 MB/s a connection", -begun.timeIntervalSinceNow, lanes))
  for s in sessions { s.invalidateAndCancel() }
  Thread.sleep(forTimeInterval: 1)
}
setvbuf(stdout, nil, _IOLBF, 0)
run("A", "default", retire: false, inTurn: false)
run("B", "default", retire: true, inTurn: false)
run("C", "default", retire: true, inTurn: true)
run("D", "background", retire: false, inTurn: false)
run("E", "background", retire: true, inTurn: true)
run("F", "default", retire: true, inTurn: true, moved: true)
run("G", "default", retire: false, inTurn: false, apart: true)
run("H", "background", retire: false, inTurn: false, apart: true)
