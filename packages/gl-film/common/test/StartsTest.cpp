#include "../Starts.h"

#include <iostream>

using namespace kroma::film;

/// Reads `file`, then sets it to each number that follows and reads it again.
int main(int argc, char **argv) {
  const std::string first(argv[1]);
  if (first == "--file") {
    std::cout << startsFile(argv[2], argv[3]) << '\n';
    return 0;
  }
  std::cout << lostStarts(first) << '\n';
  for (int at = 2; at < argc; ++at) {
    setLostStarts(first, std::stoi(argv[at]));
    std::cout << lostStarts(first) << '\n';
  }
}
