#include "probe.h"

#include "Chip.h"
#include "Film.h"
#include "Reel.h"

#include <cstdio>
#include <span>
#include <vector>

using namespace kroma::film;

namespace {

void look(const char *name, const std::string &source, GLenum kind) {
  const auto shader = glCreateShader(kind);
  const auto *text = source.c_str();
  glShaderSource(shader, 1, &text, nullptr);
  glCompileShader(shader);
  GLint good = 0;
  glGetShaderiv(shader, GL_COMPILE_STATUS, &good);
  std::vector<char> log(8192);
  glGetShaderInfoLog(shader, 8000, nullptr, log.data());
  std::fprintf(stderr, "PROBE   %s %s %s\n", name, good ? "ok" : "REFUSED", log.data());
}

void tell(const char *step) {
  std::fprintf(stderr, "PROBE %s: error %x\n", step, glGetError());
}

} // namespace

void probe_film(const void *bytes, size_t length) {
  const auto film = readFilm({static_cast<const std::byte *>(bytes), length});
  if (!film) {
    std::fputs("PROBE not a film\n", stderr);
    return;
  }
  for (const GLenum name : {GL_MAX_VERTEX_ATTRIBS, GL_MAX_VARYING_VECTORS, GL_MAX_VERTEX_UNIFORM_VECTORS, GL_MAX_FRAGMENT_UNIFORM_VECTORS, GL_MAX_TEXTURE_SIZE}) {
    GLint value = 0;
    glGetIntegerv(name, &value);
    std::fprintf(stderr, "PROBE limit %x is %d\n", name, value);
  }
  int number = 0;
  for (const auto &program : film->programs) {
    std::fprintf(stderr, "PROBE program %d\n", number++);
    look("vertex", program.vertex, GL_VERTEX_SHADER);
    look("fragment", program.fragment, GL_FRAGMENT_SHADER);
    const auto made = startProgram(program);
    const auto linked = isLinked(made);
    std::vector<char> log(8192);
    glGetProgramInfoLog(made, 8000, nullptr, log.data());
    std::fprintf(stderr, "PROBE   linked %d %s\n", linked, log.data());
    tell("  after it");
  }
  for (const auto &picture : film->pictures) {
    keepFrame(keepTexture(picture));
    std::fprintf(stderr, "PROBE picture %dx%d far %d endless %d frame %x\n", picture.wide, picture.tall, picture.farToo, picture.endless, glCheckFramebufferStatus(GL_FRAMEBUFFER));
    tell("  after it");
  }
  const auto reel = Reel::open(film);
  std::fprintf(stderr, "PROBE reel %s\n", reel ? "opened" : "REFUSED");
  tell("after the reel");
}
