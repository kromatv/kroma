#pragma once

#include "Film.h"
#include "Gl.h"

#include <memory>
#include <optional>
#include <vector>

namespace kroma::film {

struct Size {
  int wide;
  int tall;
};

struct Target {
  GLuint frame;
  Size size;
};

/// A film on the chip. Every call needs the context it was opened on.
class Reel {
  struct OnlyOpened {
    explicit OnlyOpened() = default;
  };

 public:
  /// Null when the chip refuses the film.
  static std::unique_ptr<Reel> open(std::shared_ptr<const Film> film);

  Reel(OnlyOpened, std::shared_ptr<const Film> film);
  Reel(const Reel &) = delete;
  Reel &operator=(const Reel &) = delete;

  const Film &film() const;

  /// Draws a second of the film over the whole of `target`.
  void draw(double second, const Target &target);

  /// The largest picture this chip can keep up with on a screen of that size, or nothing when even the
  /// smallest is too slow, twice in a row. It draws the film's hardest second into a picture of its own.
  std::optional<Size> fit(Size screen);

  /// Frees what the chip holds. Not needed when the context goes away.
  void release();

 private:
  struct ChipBody {
    GLuint points;
    GLuint index;
  };

  struct ChipPicture {
    GLuint texture;
    GLuint frame;
    Size size;
  };

  struct Aim {
    GLuint place;
    GLint size;
    std::size_t offset;
  };

  struct Hand {
    GLint place;
    const Numbers *numbers;
  };

  struct WiredStep {
    const Step *step;
    GLint view;
    GLsizei stride;
    std::vector<Aim> aims;
    std::vector<Hand> hands;
  };

  bool build();
  void keepBody(const Body &body);
  void keepPicture(const Picture &picture);
  void wire(const Step &step);
  void play(const WiredStep &wired, const Target &screen);
  void drawBody(const WiredStep &wired);
  void drawAll(const Target &target);
  double millisecondsFor(const Target &target);

  const std::shared_ptr<const Film> film_;
  std::vector<float> now_;
  /// Whether every program has drawn once into a frame of the kind in use. A driver finishes a program at its
  /// first picture, and that one would be late.
  bool warm_ = false;
  std::vector<GLuint> programs_;
  std::vector<ChipBody> bodies_;
  std::vector<ChipPicture> pictures_;
  std::vector<WiredStep> steps_;
};

} // namespace kroma::film
