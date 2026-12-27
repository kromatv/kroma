#include "glfilm.h"

#include "Reel.h"
#include "Shelf.h"
#include "Starts.h"

#include <memory>
#include <span>

using kroma::film::Reel;
using kroma::film::Size;

struct glfilm_reel {
  std::unique_ptr<Reel> reel;
};

int32_t glfilm_keep(const void *bytes, size_t length) {
  return kroma::film::keepFilm({static_cast<const std::byte *>(bytes), length});
}

void glfilm_drop(int32_t film) {
  kroma::film::dropFilm(film);
}

int32_t glfilm_lost_starts(const char *file) {
  return kroma::film::lostStarts(file);
}

void glfilm_set_lost_starts(const char *file, int32_t starts) {
  kroma::film::setLostStarts(file, starts);
}

glfilm_reel *glfilm_open(int32_t film) {
  auto reel = Reel::open(kroma::film::filmOf(film));
  return reel ? std::make_unique<glfilm_reel>(glfilm_reel{std::move(reel)}).release() : nullptr;
}

bool glfilm_fit(glfilm_reel *reel, int32_t *wide, int32_t *tall) {
  const auto fitted = reel->reel->fit({*wide, *tall});
  if (!fitted) return false;
  *wide = fitted->wide;
  *tall = fitted->tall;
  return true;
}

bool glfilm_draw(glfilm_reel *reel, glfilm_played played, uint32_t frame, int32_t wide, int32_t tall) {
  const auto &film = reel->reel->film();
  const auto second = film.secondAt({played.seconds, played.freed});
  reel->reel->draw(second, {frame, {wide, tall}});
  return second >= film.seconds;
}

void glfilm_close(glfilm_reel *reel) {
  const std::unique_ptr<glfilm_reel> last(reel);
}
