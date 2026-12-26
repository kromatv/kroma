#include "Chip.h"

namespace kroma::film {

namespace {

GLuint startShader(GLenum kind, const std::string &source) {
  const auto shader = glCreateShader(kind);
  const auto *text = source.c_str();
  glShaderSource(shader, 1, &text, nullptr);
  glCompileShader(shader);
  return shader;
}

void setPicture(GLenum name, GLenum value) {
  glTexParameteri(GL_TEXTURE_2D, name, static_cast<GLint>(value));
}

} // namespace

GLuint startProgram(const Program &source) {
  const auto program = glCreateProgram();
  for (const auto shader : {startShader(GL_VERTEX_SHADER, source.vertex), startShader(GL_FRAGMENT_SHADER, source.fragment)}) {
    glAttachShader(program, shader);
    glDeleteShader(shader);
  }
  glLinkProgram(program);
  return program;
}

bool isLinked(GLuint program) {
  GLint linked = GL_FALSE;
  glGetProgramiv(program, GL_LINK_STATUS, &linked);
  return linked == GL_TRUE;
}

GLuint keepBuffer(GLenum kind, std::span<const std::byte> bytes) {
  GLuint buffer = 0;
  glGenBuffers(1, &buffer);
  glBindBuffer(kind, buffer);
  glBufferData(kind, static_cast<GLsizeiptr>(bytes.size()), bytes.data(), GL_STATIC_DRAW);
  return buffer;
}

GLuint keepTexture(const Picture &picture) {
  GLuint texture = 0;
  const auto *dots = picture.dots.empty() ? nullptr : picture.dots.data();
  const GLenum edge = picture.endless ? GL_REPEAT : GL_CLAMP_TO_EDGE;
  glGenTextures(1, &texture);
  glActiveTexture(GL_TEXTURE0);
  glBindTexture(GL_TEXTURE_2D, texture);
  glPixelStorei(GL_UNPACK_ALIGNMENT, 4);
  glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, picture.wide, picture.tall, 0, GL_RGBA, GL_UNSIGNED_BYTE, dots);
  setPicture(GL_TEXTURE_MIN_FILTER, picture.farToo ? GL_LINEAR_MIPMAP_LINEAR : GL_LINEAR);
  setPicture(GL_TEXTURE_MAG_FILTER, GL_LINEAR);
  setPicture(GL_TEXTURE_WRAP_S, edge);
  setPicture(GL_TEXTURE_WRAP_T, edge);
  if (picture.farToo) glGenerateMipmap(GL_TEXTURE_2D);
  return texture;
}

GLuint keepFrame(GLuint texture) {
  GLuint frame = 0;
  glGenFramebuffers(1, &frame);
  glBindFramebuffer(GL_FRAMEBUFFER, frame);
  glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, texture, 0);
  return frame;
}

} // namespace kroma::film
