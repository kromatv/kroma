import Foundation

final class Meter: NSObject, URLSessionDownloadDelegate {
  private let lock = NSLock()
  private var written: Int64 = 0
  var bytes: Int64 { lock.withLock { written } }
  func urlSession(
    _: URLSession, downloadTask _: URLSessionDownloadTask, didWriteData _: Int64,
    totalBytesWritten total: Int64, totalBytesExpectedToWrite _: Int64
  ) { lock.withLock { written = total } }
  func urlSession(_: URLSession, downloadTask _: URLSessionDownloadTask, didFinishDownloadingTo _: URL) {}
  func urlSession(_: URLSession, task _: URLSessionTask, didCompleteWithError error: Error?) {
    if let error = error as NSError?, error.code != NSURLErrorCancelled { print("  error \(error.domain) \(error.code)") }
  }
}

typealias Service = NSURLRequest.NetworkServiceType
let services: [String: Service] = [
  "plain": .default, "responsive": .responsiveData, "av": .avStreaming, "video": .video, "background": .background,
]

func session(_ kind: String, _ service: String, _ meter: Meter) -> URLSession {
  let config: URLSessionConfiguration =
    kind != "default" ? .background(withIdentifier: "lab.\(UUID().uuidString)") : .default
  print("  \(kind) session's own service type: \(config.networkServiceType.rawValue)")
  config.isDiscretionary = kind == "discretionary"
  config.urlCache = nil
  config.networkServiceType = services[service]!
  return URLSession(configuration: config, delegate: meter, delegateQueue: nil)
}

func request(_ url: String, _ service: String) -> URLRequest {
  var asked = URLRequest(url: URL(string: url)!, cachePolicy: .reloadIgnoringLocalCacheData)
  asked.networkServiceType = services[service]!
  return asked
}

#if !os(iOS)
func sh(_ line: String) {
  let run = Process()
  run.executableURL = URL(fileURLWithPath: "/bin/sh")
  run.arguments = ["-c", line]
  try? run.run()
  run.waitUntilExit()
}
func look() {
  sh("nettop -n -x -m tcp -t external -L 1 2>/dev/null | awk -F, '/^time/ {next} !/tcp[46]/ {who=$2} /tcp[46]/ && who ~ /^(lab|nsurlsessiond)/ && $5 > 200000 && $4 == \"Established\" {print \"  \" who, $4, \"in\", $5, \"rtt\", $10, \"rcvsize\", $11, \"CLASS\", $13, \"MGT\", $14, \"CC\", $15}'")
}
#else
func look() {}
#endif

func follow(_ name: String, _ meter: Meter, _ seconds: Int) {
  var line: [String] = []
  let start = meter.bytes
  var before = start
  for second in 1...seconds {
    Thread.sleep(forTimeInterval: 1)
    if second == 3 || second == 8 { look() }
    if second % 3 == 0 {
      line.append(String((meter.bytes - before) / 3000))
      before = meter.bytes
    }
  }
  print("SPEED \(name): \((meter.bytes - start) / Int64(seconds) / 1000) KB/s; every 3 s: \(line.joined(separator: " "))")
}

let words = Array(CommandLine.arguments.dropFirst())
setvbuf(stdout, nil, _IONBF, 0)

func work() {
  let (kind, ofSession, ofRequest, seconds, url) = (words[1], words[2], words[3], Int(words[4])!, words[5])
  let meter = Meter()
  if words[0] == "speed" {
    let used = session(kind, ofSession, meter)
    used.downloadTask(with: request(url, ofRequest)).resume()
    follow("\(kind) session \(ofSession), request \(ofRequest)", meter, seconds)
    used.invalidateAndCancel()
    return
  }
  let open = session("default", "plain", meter)
  let first = open.downloadTask(with: request(url, ofRequest))
  first.resume()
  Thread.sleep(forTimeInterval: 5)
  let gone = DispatchSemaphore(value: 0)
  nonisolated(unsafe) var kept: Data?
  first.cancel { kept = $0; gone.signal() }
  gone.wait()
  print("  left at \(meter.bytes), resume data \(kept?.count ?? 0)")
  let used = session(kind, ofSession, meter)
  used.downloadTask(withResumeData: kept!).resume()
  follow("resumed in \(kind) session \(ofSession), request \(ofRequest)", meter, seconds)
  used.invalidateAndCancel()
}
work()
