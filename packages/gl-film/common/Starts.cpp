#include "Starts.h"

#include <fcntl.h>
#include <unistd.h>

#include <chrono>
#include <condition_variable>
#include <filesystem>
#include <format>
#include <fstream>
#include <mutex>
#include <stop_token>
#include <string_view>
#include <system_error>
#include <thread>

namespace kroma::film {

namespace {

void keep(const std::string &file, std::string_view number) {
  const auto kept = open(file.c_str(), O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
  if (kept < 0) return;
  if (write(kept, number.data(), number.size()) > 0) fsync(kept);
  close(kept);
}

void forget(const std::stop_token &counted, const std::string &file, std::chrono::milliseconds lived) {
  std::mutex alone;
  std::condition_variable asked;
  const std::stop_callback ask(counted, [&alone, &asked] {
    const std::scoped_lock held(alone);
    asked.notify_one();
  });
  std::unique_lock waiting(alone);
  const auto isAsked = [&counted] { return counted.stop_requested(); };
  if (!asked.wait_for(waiting, lived, isAsked)) unlink(file.c_str());
}

} // namespace

int lostStarts(const std::string &file) {
  std::ifstream kept(file);
  int starts = 0;
  return kept >> starts ? starts : 0;
}

void setLostStarts(const std::string &file, int starts, std::chrono::milliseconds lived) {
  static std::jthread forgetting;
  forgetting = {};
  if (starts == 0) {
    forgetting = std::jthread(forget, file, lived);
  } else {
    keep(file, std::to_string(starts));
  }
}

std::string startsFile(const std::string &folder, const std::string &package) {
  std::error_code unknown;
  const auto placed = std::filesystem::last_write_time(package, unknown).time_since_epoch();
  const auto second = std::chrono::duration_cast<std::chrono::seconds>(placed).count();
  return std::format("{}gl-film-{}", folder, unknown ? 0 : second);
}

} // namespace kroma::film
