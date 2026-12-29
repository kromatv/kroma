#pragma once

#include "ServerBrowser.h"

#include <folly/dynamic.h>

#include <algorithm>
#include <string>

namespace kroma::discovery {

/// Browses for KROMA servers during at most `timeoutMs`, and hands them over as
/// the module's JavaScript reads them. `failed` hears why none could be asked.
template <typename Failed>
folly::dynamic browseAnswer(double timeoutMs, Failed failed) {
  constexpr double kMaxTimeoutMs = 10000;
  const auto bounded = std::clamp(timeoutMs, 0.0, kMaxTimeoutMs);
  const auto result = browseServices("_kroma._tcp.local", std::chrono::milliseconds(static_cast<long>(bounded)));
  if (result.error) failed("ServerDiscovery: " + result.error.message());
  folly::dynamic found = folly::dynamic::array();
  for (const auto &server : result.servers) {
    found.push_back(folly::dynamic::object("name", server.name)("host", server.host)("port", server.port));
  }
  return found;
}

} // namespace kroma::discovery
