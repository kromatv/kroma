#include "BrowseAnswer.h"

#include "expo/ExpoModuleRegistry.h"
#include "expo/ModuleDefinition.h"
#include "src/logging/Log.h"

#include <string>
#include <thread>

namespace kroma::discovery {

namespace {

void warn(const std::string &message) {
  rntizen::log(rntizen::LogLevel::Warning, message);
}

class ServerDiscoveryModule final : public rntizen::expo::Module {
 public:
  rntizen::expo::ModuleDefinition definition() override {
    return rntizen::expo::ModuleDefinition("ServerDiscovery")
        .asyncFunction("browse", [](double timeoutMs, rntizen::expo::Promise promise) {
          std::thread([timeoutMs, promise] { promise.resolve(browseAnswer(timeoutMs, warn)); }).detach();
        });
  }
};

} // namespace

} // namespace kroma::discovery

RN_TIZEN_EXPO_MODULE(ServerDiscovery, kroma::discovery::ServerDiscoveryModule);
