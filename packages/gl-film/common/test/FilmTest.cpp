#include "../Film.h"

#include <algorithm>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <iterator>
#include <string>
#include <vector>

using namespace kroma::film;

namespace {

std::vector<std::byte> bytesOf(const char *path) {
  std::ifstream file(path, std::ios::binary);
  const std::string text{std::istreambuf_iterator<char>(file), {}};
  std::vector<std::byte> bytes;
  for (const char letter : text) bytes.push_back(static_cast<std::byte>(letter));
  return bytes;
}

void tell(const Step &step) {
  std::cout << "step " << step.program << ' ' << step.body << ' ' << step.into << ' ' << step.first << ' '
            << std::ranges::find(kBlends, step.blend) - kBlends.begin() << ' ' << step.power;
  for (const auto &read : step.reads) std::cout << ' ' << read.name << '=' << read.picture;
  for (const auto &one : step.numbers) {
    std::cout << ' ' << one.name << '=' << one.size << 'x' << one.count << '@' << one.from;
  }
  std::cout << '\n';
}

void tell(const Film &film) {
  std::cout << "film " << film.seconds << ' ' << film.rate << ' ' << film.stride << ' ' << film.hardest << ' '
            << film.moments.size() << '\n';
  for (const auto &program : film.programs) std::cout << "program " << program.vertex << ' ' << program.fragment << '\n';
  for (const auto &body : film.bodies) {
    std::cout << "body " << body.points.size() << ' ' << body.index.size();
    for (const auto &attribute : body.layout) std::cout << ' ' << attribute.name << '=' << attribute.size;
    std::cout << '\n';
  }
  for (const auto &picture : film.pictures) {
    std::cout << "picture " << picture.wide << ' ' << picture.tall << ' ' << picture.endless << ' ' << picture.farToo
              << ' ' << picture.dots.size() << '\n';
  }
  for (const auto &step : film.steps) tell(step);
}

} // namespace

/// Reads the film of a file and says what is in it, or, for each pair of seconds that follows, which one it shows.
int main(int count, char **told) {
  const auto film = readFilm(bytesOf(told[1]));
  if (!film) {
    std::cout << "refused\n";
    return 0;
  }
  if (count < 4) tell(*film);
  for (int i = 2; i + 1 < count; i += 2) {
    const double second = film->secondAt({std::strtod(told[i], nullptr), std::strtod(told[i + 1], nullptr)});
    std::vector<float> now(film->stride);
    film->readMoment(second, now);
    std::cout << second;
    for (const float number : now) std::cout << ' ' << number;
    std::cout << '\n';
  }
  return 0;
}
