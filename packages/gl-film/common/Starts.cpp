#include "Starts.h"

#include <fcntl.h>
#include <unistd.h>

#include <chrono>
#include <filesystem>
#include <fstream>
#include <mutex>
#include <system_error>
#include <thread>

namespace kroma::film {

namespace {

std::mutex keeping;
unsigned told = 0;

void keep(const std::string &file, const std::string &number) {
  const auto kept = open(file.c_str(), O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
  if (kept < 0) return;
  if (write(kept, number.data(), number.size()) > 0) fsync(kept);
  close(kept);
}

void forgetAfter(const std::string &file, std::chrono::milliseconds lived) {
  std::thread([file, lived, asked = told] {
    std::this_thread::sleep_for(lived);
    const std::lock_guard alone(keeping);
    if (told == asked) unlink(file.c_str());
  }).detach();
}

} // namespace

int lostStarts(const std::string &file) {
  std::ifstream kept(file);
  int starts = 0;
  return kept >> starts ? starts : 0;
}

void setLostStarts(const std::string &file, int starts, std::chrono::milliseconds lived) {
  const std::lock_guard alone(keeping);
  ++told;
  if (starts == 0) {
    forgetAfter(file, lived);
  } else {
    keep(file, std::to_string(starts));
  }
}

std::string startsFile(const std::string &folder, const std::string &package) {
  std::error_code unknown;
  const auto placed = std::filesystem::last_write_time(package, unknown).time_since_epoch();
  const auto second = std::chrono::duration_cast<std::chrono::seconds>(placed).count();
  return folder + "gl-film-" + std::to_string(unknown ? 0 : second);
}

} // namespace kroma::film
