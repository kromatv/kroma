#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <span>
#include <string>
#include <vector>

namespace kroma::film {

struct Program {
  std::string vertex;
  std::string fragment;
};

struct Attribute {
  std::string name;
  int size;
};

struct Body {
  std::vector<Attribute> layout;
  std::vector<float> points;
  std::vector<std::uint16_t> index;
};

struct Picture {
  int wide;
  int tall;
  bool endless;
  bool farToo;
  std::vector<std::byte> dots;
};

enum class Blend { None, Over, Add, Screen, Cut };

/// As `src/pack.ts` numbers them.
inline constexpr std::array kBlends{Blend::None, Blend::Over, Blend::Add, Blend::Screen, Blend::Cut};

struct Read {
  std::string name;
  std::size_t picture;
};

struct Numbers {
  std::string name;
  int size;
  int count;
  std::size_t from;
};

inline constexpr int kScreen = -1;

struct Step {
  std::size_t program;
  std::size_t body;
  int into;
  bool first;
  Blend blend;
  std::size_t power;
  std::vector<Read> reads;
  std::vector<Numbers> numbers;
};

/// Where a film breathes until it may end: its clock swings there and back between these two seconds.
struct Rest {
  float from;
  float to;
  float swing;
};

/// For how many seconds a film has played, and for how many it had when it was let go to its end.
struct Played {
  double seconds;
  double freed;
};

/// A film for the graphics chip, as `src/film.ts` describes it.
struct Film {
  std::size_t stride;
  float seconds;
  float rate;
  float hardest;
  Rest rest;
  std::vector<float> moments;
  std::vector<Program> programs;
  std::vector<Body> bodies;
  std::vector<Picture> pictures;
  std::vector<Step> steps;

  /// The second of the film to show. One that may end before it comes to its rest does not stop there.
  double secondAt(Played played) const;

  /// Writes the numbers of a second of the film into `now`, which holds `stride` of them.
  void readMoment(double second, std::span<float> now) const;
};

/// Reads a film that `src/pack.ts` packed, or null when the bytes are not one.
std::shared_ptr<const Film> readFilm(std::span<const std::byte> bytes);

} // namespace kroma::film
