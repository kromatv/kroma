#pragma once

#include "Film.h"

#include <algorithm>
#include <chrono>
#include <limits>
#include <optional>

namespace kroma::film {

/// The clock of a film, which stands on the first frame until it is cued.
class Timeline {
 public:
  /// Plays as if the film had begun at that time, in milliseconds since 1970. Zero cues nothing.
  void cue(double begun) {
    if (begun <= 0 || begun == cued_) return;
    cued_ = begun;
    const std::chrono::duration<double, std::milli> now = std::chrono::system_clock::now().time_since_epoch();
    const std::chrono::duration<double, std::milli> gone(std::max(0.0, now.count() - begun));
    begun_ = Clock::now() - std::chrono::duration_cast<Clock::duration>(gone);
  }

  /// Lets the film go on past its rest, from now on.
  void letEnd() {
    if (!freed_) freed_ = Clock::now();
  }

  bool plays() const {
    return cued_ > 0;
  }

  Played played() const {
    if (!plays()) return {0, 0};
    return {since(Clock::now()), freed_ ? since(*freed_) : std::numeric_limits<double>::infinity()};
  }

 private:
  using Clock = std::chrono::steady_clock;

  double since(Clock::time_point time) const {
    return std::chrono::duration<double>(time - begun_).count();
  }

  double cued_{0};
  Clock::time_point begun_;
  std::optional<Clock::time_point> freed_;
};

} // namespace kroma::film
