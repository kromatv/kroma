#include "BrowseAnswer.h"

#include "expo/ExpoModuleRegistry.h"
#include "expo/ModuleDefinition.h"
#include "logging/Log.h"

#include <string>
#include <thread>

namespace kroma::discovery {

namespace {

void warn(const std::string &message) {
  rnwebos::log(rnwebos::LogLevel::Warning, message);
}

class ServerDiscoveryModule final : public rnwebos::expo::Module {
 public:
  rnwebos::expo::ModuleDefinition definition() override {
    return rnwebos::expo::ModuleDefinition("ServerDiscovery")
        .asyncFunction("browse", [](double timeoutMs, rnwebos::expo::Promise promise) {
          std::thread([timeoutMs, promise] { promise.resolve(browseAnswer(timeoutMs, warn)); }).detach();
        });
  }
};

} // namespace

} // namespace kroma::discovery

RN_WEBOS_EXPO_MODULE(ServerDiscovery, kroma::discovery::ServerDiscoveryModule);
