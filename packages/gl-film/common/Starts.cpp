#include "Starts.h"

#include <fcntl.h>
#include <unistd.h>

#include <chrono>
#include <filesystem>
#include <format>
#include <fstream>
#include <future>
#include <string_view>
#include <system_error>

namespace kroma::film {

namespace {

void keep(const std::string &file, std::string_view number) {
  const auto kept = open(file.c_str(), O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
  if (kept < 0) return;
  if (write(kept, number.data(), number.size()) > 0) fsync(kept);
  close(kept);
}

class Forgetting {
public:
  void begin(const std::string &file, std::chrono::milliseconds lived) {
    undo();
    over_ = std::async(std::launch::async, [file, lived, undone = undone_.get_future()] {
      if (undone.wait_for(lived) == std::future_status::timeout) unlink(file.c_str());
    });
  }

  void undo() {
    undone_ = {};
    over_ = {};
  }

private:
  std::future<void> over_;
  // Last, so that it goes first: that ends the wait, which `over_` stays for.
  std::promise<void> undone_;
};

} // namespace

int lostStarts(const std::string &file) {
  std::ifstream kept(file);
  int starts = 0;
  return kept >> starts ? starts : 0;
}

void setLostStarts(const std::string &file, int starts, std::chrono::milliseconds lived) {
  static Forgetting forgetting;
  if (starts == 0) {
    forgetting.begin(file, lived);
  } else {
    forgetting.undo();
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
