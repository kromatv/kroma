#include "Film.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <numbers>
#include <stdexcept>
#include <type_traits>
#include <utility>

namespace kroma::film {

namespace {

constexpr std::int32_t kVersion = 2;
constexpr std::int32_t kMostNumbersInOne = 4;

class Reader {
 public:
  explicit Reader(std::span<const std::byte> bytes) : bytes_(bytes) {}

  template <typename Value>
  Value one() {
    Value value;
    std::memcpy(&value, take(sizeof value).data(), sizeof value);
    return value;
  }

  std::int32_t whole() {
    return one<std::int32_t>();
  }

  std::int32_t wholeFrom(std::int32_t least, std::int64_t end) {
    const auto value = whole();
    if (value < least || value >= end) throw std::out_of_range("a number of the film");
    return value;
  }

  std::size_t placeIn(std::size_t length) {
    return static_cast<std::size_t>(wholeFrom(0, static_cast<std::int64_t>(length)));
  }

  template <typename Value>
  std::vector<Value> row() {
    static_assert(std::is_trivially_copyable_v<Value>);
    const auto count = placeIn(bytes_.size() + 1);
    const auto bytes = take(count * sizeof(Value));
    std::vector<Value> values(count);
    if (count > 0) std::memcpy(values.data(), bytes.data(), bytes.size());
    return values;
  }

  std::string text() {
    const auto letters = row<char>();
    return {letters.begin(), letters.end()};
  }

  template <typename Make>
  auto list(Make make) {
    std::vector<std::invoke_result_t<Make>> items;
    for (auto left = placeIn(bytes_.size() + 1); left > 0; --left) items.push_back(make());
    return items;
  }

 private:
  std::span<const std::byte> take(std::size_t count) {
    const auto padded = (count + 3) / 4 * 4;
    if (padded > bytes_.size() - at_) throw std::out_of_range("the end of the film");
    const auto taken = bytes_.subspan(at_, count);
    at_ += padded;
    return taken;
  }

  std::span<const std::byte> bytes_;
  std::size_t at_{0};
};

Body readBody(Reader &from) {
  Body body;
  body.layout = from.list([&from] {
    auto name = from.text();
    return Attribute{std::move(name), from.wholeFrom(1, kMostNumbersInOne + 1)};
  });
  body.points = from.row<float>();
  body.index = from.row<std::uint16_t>();
  std::size_t stride = 0;
  for (const auto &attribute : body.layout) stride += static_cast<std::size_t>(attribute.size);
  if (const auto count = stride == 0 ? 0 : body.points.size() / stride;
      std::ranges::any_of(body.index, [count](std::uint16_t corner) { return corner >= count; })) {
    throw std::out_of_range("a corner of a body");
  }
  return body;
}

Picture readPicture(Reader &from) {
  constexpr std::int32_t kLargest = 4096;
  Picture picture;
  picture.wide = from.wholeFrom(1, kLargest + 1);
  picture.tall = from.wholeFrom(1, kLargest + 1);
  picture.endless = from.whole() != 0;
  picture.farToo = from.whole() != 0;
  picture.dots = from.row<std::byte>();
  if (const auto whole = static_cast<std::size_t>(picture.wide) * static_cast<std::size_t>(picture.tall) * 4;
      !picture.dots.empty() && picture.dots.size() != whole) {
    throw std::out_of_range("the dots of a picture");
  }
  return picture;
}

Numbers readNumbers(Reader &from, std::size_t stride) {
  Numbers numbers;
  numbers.name = from.text();
  numbers.size = from.wholeFrom(1, kMostNumbersInOne + 1);
  numbers.count = from.wholeFrom(1, static_cast<std::int64_t>(stride) + 1);
  numbers.from = from.placeIn(stride);
  if (const auto held = static_cast<std::size_t>(numbers.size) * static_cast<std::size_t>(numbers.count);
      held > stride - numbers.from) {
    throw std::out_of_range("the numbers of a step");
  }
  return numbers;
}

Step readStep(Reader &from, const Film &film) {
  Step step;
  step.program = from.placeIn(film.programs.size());
  step.body = from.placeIn(film.bodies.size());
  step.into = from.wholeFrom(kScreen, static_cast<std::int64_t>(film.pictures.size()));
  step.first = from.whole() != 0;
  step.blend = kBlends[from.placeIn(kBlends.size())];
  step.power = from.placeIn(film.stride);
  step.reads = from.list([&from, &film] {
    auto name = from.text();
    return Read{std::move(name), from.placeIn(film.pictures.size())};
  });
  step.numbers = from.list([&from, &film] { return readNumbers(from, film.stride); });
  return step;
}

Film readWhole(Reader from) {
  constexpr std::int32_t kMostNumbers = 1 << 16;
  if (from.whole() != kVersion) throw std::out_of_range("another version");
  Film film;
  film.stride = static_cast<std::size_t>(from.wholeFrom(1, kMostNumbers));
  film.seconds = from.one<float>();
  film.rate = from.one<float>();
  film.hardest = from.one<float>();
  film.rest = {from.one<float>(), from.one<float>(), from.one<float>()};
  film.moments = from.row<float>();
  if (film.moments.empty() || film.moments.size() % film.stride != 0) throw std::out_of_range("the moments");
  film.programs = from.list([&from] {
    auto vertex = from.text();
    return Program{std::move(vertex), from.text()};
  });
  film.bodies = from.list([&from] { return readBody(from); });
  film.pictures = from.list([&from] { return readPicture(from); });
  film.steps = from.list([&from, &film] { return readStep(from, film); });
  return film;
}

} // namespace

double Film::secondAt(Played played) const {
  const double rested = std::min(played.seconds, played.freed) - rest.from;
  if (rested <= 0) return played.seconds;
  const double part = (1 - std::cos(2 * std::numbers::pi * rested / rest.swing)) / 2;
  return rest.from + (rest.to - rest.from) * part + std::max(0.0, played.seconds - played.freed);
}

void Film::readMoment(double second, std::span<float> now) const {
  const auto last = moments.size() / stride - 1;
  const auto at = std::clamp(second * static_cast<double>(rate), 0.0, static_cast<double>(last));
  const auto first = static_cast<std::size_t>(at);
  const auto part = static_cast<float>(at - std::floor(at));
  const auto before = std::span(moments).subspan(first * stride, stride);
  const auto after = std::span(moments).subspan(std::min(first + 1, last) * stride, stride);
  for (std::size_t i = 0; i < stride; ++i) now[i] = before[i] + (after[i] - before[i]) * part;
}

std::shared_ptr<const Film> readFilm(std::span<const std::byte> bytes) {
  try {
    return std::make_shared<const Film>(readWhole(Reader(bytes)));
  } catch (const std::out_of_range &) {
    return nullptr;
  }
}

} // namespace kroma::film
