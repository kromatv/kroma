#pragma once

#include "Film.h"
#include "Gl.h"

#include <cstddef>
#include <span>

namespace kroma::film {

/// Starts to build a program, and returns at once: the chip may do several at the same time.
GLuint startProgram(const Program &source);

/// Waits for a program, and says whether the chip took it.
bool isLinked(GLuint program);

GLuint keepBuffer(GLenum kind, std::span<const std::byte> bytes);

GLuint keepTexture(const Picture &picture);

/// What draws into a texture.
GLuint keepFrame(GLuint texture);

} // namespace kroma::film
