import Foundation
import Network

/** The TLS connection to a Google Cast device, which shows a certificate it signed itself.
 It lasts as long as iOS lets a pressed button work. */
final class CastConnection: CastWire {
  private static let port: NWEndpoint.Port = 8009
  private static let reach = 5
  private static let patience: TimeInterval = 25
  private static let longest: UInt32 = 1 << 20
  private static let queue = DispatchQueue(label: "tv.kroma.cast")

  private let connection: NWConnection

  @Sendable static func open(_ host: String) async throws -> any CastWire {
    let wire = CastConnection(to: host)
    try await wire.start()
    return wire
  }

  private init(to host: String) {
    let tls = NWProtocolTLS.Options()
    sec_protocol_options_set_verify_block(tls.securityProtocolOptions, { _, _, take in take(true) }, Self.queue)
    let tcp = NWProtocolTCP.Options()
    tcp.connectionTimeout = Self.reach
    connection = NWConnection(host: .init(host), port: Self.port, using: NWParameters(tls: tls, tcp: tcp))
  }

  func send(_ message: Data) async throws {
    let length = withUnsafeBytes(of: UInt32(message.count).bigEndian) { Data($0) }
    try await withCheckedThrowingContinuation { (sent: CheckedContinuation<Void, any Error>) in
      connection.send(
        content: length + message,
        completion: .contentProcessed { error in
          sent.resume(with: error.map(Result.failure) ?? .success(()))
        })
    }
  }

  func receive() async throws -> Data {
    let length = try await read(4).reduce(UInt32(0)) { $0 << 8 | UInt32($1) }
    guard length <= Self.longest else {
      throw TelevisionError("the TV sent a message of \(length) bytes")
    }
    return try await read(Int(length))
  }

  func close() {
    connection.cancel()
  }

  private func start() async throws {
    try await withCheckedThrowingContinuation { (opened: CheckedContinuation<Void, any Error>) in
      connection.stateUpdateHandler = { [connection] state in
        guard let outcome = state.outcome else {
          return
        }
        connection.stateUpdateHandler = nil
        opened.resume(with: outcome)
      }
      connection.start(queue: Self.queue)
    }
    Self.queue.asyncAfter(deadline: .now() + Self.patience) { [connection] in
      connection.cancel()
    }
  }

  private func read(_ count: Int) async throws -> Data {
    try await withCheckedThrowingContinuation { arrived in
      connection.receive(minimumIncompleteLength: count, maximumLength: count) { data, _, _, error in
        guard let data, data.count == count else {
          arrived.resume(throwing: error ?? TelevisionError("the TV closed the connection"))
          return
        }
        arrived.resume(returning: data)
      }
    }
  }
}

extension NWConnection.State {
  fileprivate var outcome: Result<Void, any Error>? {
    switch self {
    case .ready: .success(())
    case .waiting(let error), .failed(let error): .failure(error)
    case .cancelled: .failure(TelevisionError("the TV did not answer"))
    default: nil
    }
  }
}
