#include "Shelf.h"

#include <map>
#include <mutex>
#include <utility>

namespace kroma::film {

namespace {

struct Shelf {
  std::mutex lock;
  std::map<int, std::shared_ptr<const Film>> films;
  int last{0};
};

Shelf &shelf() {
  static Shelf kept;
  return kept;
}

} // namespace

int keepFilm(std::span<const std::byte> bytes) {
  auto film = readFilm(bytes);
  if (!film) return 0;
  auto &kept = shelf();
  const std::scoped_lock hold(kept.lock);
  kept.films.try_emplace(++kept.last, std::move(film));
  return kept.last;
}

void dropFilm(int number) {
  auto &kept = shelf();
  const std::scoped_lock hold(kept.lock);
  kept.films.erase(number);
}

std::shared_ptr<const Film> filmOf(int number) {
  auto &kept = shelf();
  const std::scoped_lock hold(kept.lock);
  const auto found = kept.films.find(number);
  return found == kept.films.end() ? nullptr : found->second;
}

} // namespace kroma::film
