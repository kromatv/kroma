#pragma once

#include "Film.h"
#include "Shelf.h"
#include "Timeline.h"

#include <folly/dynamic.h>

#include <memory>

namespace kroma::film {

/// What the view of a television shows: the film JavaScript named, where it is in it, and what it has told of it.
class Showing {
 public:
  void setFilm(const folly::dynamic &number) {
    film_ = filmOf(number.isNumber() ? static_cast<int>(number.asDouble()) : 0);
    isOpened_ = false;
  }

  void setBegun(const folly::dynamic &time) {
    timeline_.cue(time.isNumber() ? time.asDouble() : 0);
    isOver_ = false;
  }

  void setMayEnd(const folly::dynamic &mayEnd) {
    if (mayEnd.isBool() && mayEnd.getBool()) timeline_.letEnd();
  }

  const std::shared_ptr<const Film> &film() const {
    return film_;
  }

  /// True once for each film: when it is time to open it.
  bool opens() {
    if (!film_ || isOpened_) return false;
    isOpened_ = true;
    isShown_ = false;
    return true;
  }

  bool plays() const {
    return timeline_.plays() && !isOver_;
  }

  bool isOver() const {
    return isOver_;
  }

  /// The second of the film to draw now.
  double second() const {
    return film_->secondAt(timeline_.played());
  }

  /// Call when that second is drawn: tells its first picture and its end, once each.
  template <typename Tell>
  void drawn(double second, Tell tell) {
    if (!isShown_) {
      isShown_ = true;
      tell("onReady");
    }
    if (second < film_->seconds || isOver_) return;
    isOver_ = true;
    tell("onEnd");
  }

 private:
  Timeline timeline_;
  std::shared_ptr<const Film> film_;
  bool isOpened_{false};
  bool isShown_{false};
  bool isOver_{false};
};

} // namespace kroma::film
