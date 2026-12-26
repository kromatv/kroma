#pragma once

#include "Reel.h"

#include "include/core/SkImage.h"
#include "include/gpu/ganesh/GrDirectContext.h"

#include <memory>

namespace kroma::film {

/// Draws a film into a picture that Skia shows, in the context that Skia draws with. Main thread only.
class Projector {
  struct OnlyOpened {
    explicit OnlyOpened() = default;
  };

 public:
  /// Null when the chip refuses the film, or cannot draw it fast enough at any size.
  static std::unique_ptr<Projector> open(GrDirectContext &skia, std::shared_ptr<const Film> film, Size screen);

  Projector(OnlyOpened, GrDirectContext &skia);
  ~Projector();

  Projector(const Projector &) = delete;
  Projector &operator=(const Projector &) = delete;

  /// A second of the film, in a picture that changes with the next one.
  sk_sp<SkImage> draw(double second);

 private:
  bool begin(std::shared_ptr<const Film> film, Size screen);

  const sk_sp<GrDirectContext> skia_;
  std::unique_ptr<Reel> reel_;
  Target target_{0, {0, 0}};
  GLuint texture_{0};
};

} // namespace kroma::film
