#pragma once

#include "Film.h"

#include <cstddef>
#include <memory>
#include <span>

namespace kroma::film {

/// Keeps a film for the views that show it, and gives its number, or 0 when the bytes are no film. Any thread.
int keepFilm(std::span<const std::byte> bytes);

void dropFilm(int number);

/// Null when nothing is kept under that number.
std::shared_ptr<const Film> filmOf(int number);

} // namespace kroma::film
