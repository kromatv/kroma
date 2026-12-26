#include "../Starts.h"

#include <iostream>
#include <thread>

using namespace kroma::film;

namespace {

constexpr std::chrono::milliseconds kLived{40};

} // namespace

/// Reads `file`, then sets it to each number that follows and reads it again. A `+` waits before it reads.
int main(int argc, char **argv) {
  const std::string first(argv[1]);
  if (first == "--file") {
    std::cout << startsFile(argv[2], argv[3]) << '\n';
    return 0;
  }
  std::cout << lostStarts(first) << '\n';
  for (int at = 2; at < argc; ++at) {
    if (const std::string next(argv[at]); next == "+") {
      std::this_thread::sleep_for(kLived * 3);
    } else {
      setLostStarts(first, std::stoi(next), kLived);
    }
    std::cout << lostStarts(first) << '\n';
  }
}
