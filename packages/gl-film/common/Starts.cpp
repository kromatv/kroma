#include "Starts.h"

#include <fcntl.h>
#include <unistd.h>

#include <chrono>
#include <filesystem>
#include <fstream>
#include <system_error>

namespace kroma::film {

int lostStarts(const std::string &file) {
  std::ifstream kept(file);
  int starts = 0;
  return kept >> starts ? starts : 0;
}

void setLostStarts(const std::string &file, int starts) {
  if (starts == 0) {
    unlink(file.c_str());
    return;
  }
  const auto kept = open(file.c_str(), O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
  if (kept < 0) return;
  const auto number = std::to_string(starts);
  if (write(kept, number.data(), number.size()) > 0) fsync(kept);
  close(kept);
}

std::string startsFile(const std::string &folder, const std::string &package) {
  std::error_code unknown;
  const auto placed = std::filesystem::last_write_time(package, unknown).time_since_epoch();
  const auto second = std::chrono::duration_cast<std::chrono::seconds>(placed).count();
  return folder + "gl-film-" + std::to_string(unknown ? 0 : second);
}

} // namespace kroma::film
