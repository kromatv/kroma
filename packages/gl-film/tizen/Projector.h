#pragma once

#include "Reel.h"

#include <memory>

namespace kroma::film {

/// Draws a film into an image object, with a context of its own. Main thread only.
class Projector {
  struct OnlyOpened {
    explicit OnlyOpened() = default;
  };

 public:
  /// Null when this canvas has no OpenGL ES, or its chip cannot draw the film fast enough at any size.
  static std::unique_ptr<Projector> open(Evas_Object *image, std::shared_ptr<const Film> film, Size screen);

  Projector(OnlyOpened, Evas_Object *image, Evas_GL *gl);
  ~Projector();

  Projector(const Projector &) = delete;
  Projector &operator=(const Projector &) = delete;

  /// Draws a second of the film. Call while the canvas asks for the image's pixels.
  void draw(double second);

 private:
  bool begin(std::shared_ptr<const Film> film, Size screen);
  bool keepSurface(Size size);
  void dropSurface();
  bool enter();

  Evas_Object *const image_;
  Evas_GL *const gl_;
  Evas_GL_Context *context_{nullptr};
  Evas_GL_Surface *surface_{nullptr};
  Size size_{0, 0};
  std::unique_ptr<Reel> reel_;
};

} // namespace kroma::film
