#include "Reel.h"

#include "Chip.h"

#include <algorithm>
#include <array>
#include <bit>
#include <chrono>
#include <cmath>
#include <ranges>
#include <utility>

namespace kroma::film {

namespace {

/// Below this a step adds nothing that eight bits can show.
constexpr float kNothing = 0.002F;

constexpr double kMostDots = 3840.0 * 2160.0;

/// How large the film is drawn, of the screen's own size: the first that is fast enough.
constexpr std::array<double, 6> kSizes{0.375, 0.25, 0.1875, 0.15, 0.125, 0.1};

/// The smallest size for any screen, and how many dots a smaller one still has to have.
constexpr double kSmall = 0.375;
constexpr double kFewDots = 0;

/// Milliseconds a frame may take, of the 16 there are.
constexpr double kFast = 60000;

/// With the smallest picture: fifteen frames in a second still are a film.
constexpr double kSlowest = 60000;

void blendAs(Blend blend) {
  using enum Blend;
  switch (blend) {
    case None: glBlendFunc(GL_ONE, GL_ZERO); break;
    case Over: glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA); break;
    case Add: glBlendFunc(GL_ONE, GL_ONE); break;
    case Screen: glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_COLOR); break;
    case Cut: glBlendFunc(GL_ZERO, GL_SRC_ALPHA); break;
  }
}

void tell(GLint place, const Numbers &numbers, const float *own) {
  switch (numbers.size) {
    case 1: glUniform1fv(place, numbers.count, own); break;
    case 2: glUniform2fv(place, numbers.count, own); break;
    case 3: glUniform3fv(place, numbers.count, own); break;
    default: glUniform4fv(place, numbers.count, own); break;
  }
}

void beginFrame() {
  glDisable(GL_SCISSOR_TEST);
  glDisable(GL_STENCIL_TEST);
  glDisable(GL_DEPTH_TEST);
  glDisable(GL_CULL_FACE);
  glDisable(GL_DITHER);
  glEnable(GL_BLEND);
  glBlendEquation(GL_FUNC_ADD);
  glColorMask(GL_TRUE, GL_TRUE, GL_TRUE, GL_TRUE);
  glClearColor(0, 0, 0, 1);
}

Size scaled(Size screen, double by) {
  const auto side = [by](int length) { return std::max(1, static_cast<int>(std::lround(length * by))); };
  return {side(screen.wide), side(screen.tall)};
}

} // namespace

std::unique_ptr<Reel> Reel::open(std::shared_ptr<const Film> film) {
  if (!film) return nullptr;
  auto reel = std::make_unique<Reel>(OnlyOpened{}, std::move(film));
  if (reel->build()) return reel;
  reel->release();
  return nullptr;
}

Reel::Reel(OnlyOpened, std::shared_ptr<const Film> film) : film_(std::move(film)), now_(film_->stride) {}

const Film &Reel::film() const {
  return *film_;
}

bool Reel::build() {
  for (const auto &program : film_->programs) programs_.push_back(startProgram(program));
  if (!std::ranges::all_of(programs_, isLinked)) return false;
  for (const auto &body : film_->bodies) keepBody(body);
  for (const auto &picture : film_->pictures) keepPicture(picture);
  for (const auto &step : film_->steps) wire(step);
  return glGetError() == GL_NO_ERROR;
}

void Reel::keepBody(const Body &body) {
  bodies_.push_back(
      {keepBuffer(GL_ARRAY_BUFFER, std::as_bytes(std::span(body.points))),
       keepBuffer(GL_ELEMENT_ARRAY_BUFFER, std::as_bytes(std::span(body.index)))});
}

void Reel::keepPicture(const Picture &picture) {
  const auto texture = keepTexture(picture);
  pictures_.push_back({texture, keepFrame(texture), {picture.wide, picture.tall}});
}

void Reel::wire(const Step &step) {
  const auto program = programs_[step.program];
  WiredStep wired{&step, glGetUniformLocation(program, "uView"), 0, {}, {}};
  glUseProgram(program);
  for (std::size_t unit = 0; unit < step.reads.size(); ++unit) {
    glUniform1i(glGetUniformLocation(program, step.reads[unit].name.c_str()), static_cast<GLint>(unit));
  }
  std::size_t offset = 0;
  for (const auto &[name, size] : film_->bodies[step.body].layout) {
    if (const auto place = glGetAttribLocation(program, name.c_str()); place >= 0) {
      wired.aims.push_back({static_cast<GLuint>(place), size, offset});
    }
    offset += static_cast<std::size_t>(size) * sizeof(float);
  }
  wired.stride = static_cast<GLsizei>(offset);
  for (const auto &numbers : step.numbers) {
    if (const auto place = glGetUniformLocation(program, numbers.name.c_str()); place >= 0) {
      wired.hands.push_back({place, &numbers});
    }
  }
  steps_.push_back(std::move(wired));
}

void Reel::draw(double second, const Target &target) {
  if (!std::exchange(warm_, true)) drawAll(target);
  film_->readMoment(second, now_);
  beginFrame();
  for (const auto &wired : steps_) play(wired, target);
}

void Reel::play(const WiredStep &wired, const Target &screen) {
  const auto &step = *wired.step;
  const auto *own = step.into == kScreen ? nullptr : &pictures_[static_cast<std::size_t>(step.into)];
  const auto [wide, tall] = own != nullptr ? own->size : screen.size;
  glBindFramebuffer(GL_FRAMEBUFFER, own != nullptr ? own->frame : screen.frame);
  glViewport(0, 0, wide, tall);
  if (step.first) glClear(GL_COLOR_BUFFER_BIT);
  if (now_[step.power] <= kNothing) return;
  glUseProgram(programs_[step.program]);
  for (std::size_t unit = 0; unit < step.reads.size(); ++unit) {
    glActiveTexture(GL_TEXTURE0 + static_cast<GLenum>(unit));
    glBindTexture(GL_TEXTURE_2D, pictures_[step.reads[unit].picture].texture);
  }
  for (const auto &[place, numbers] : wired.hands) tell(place, *numbers, &now_[numbers->from]);
  glUniform2f(wired.view, static_cast<GLfloat>(wide), static_cast<GLfloat>(tall));
  blendAs(step.blend);
  drawBody(wired);
}

void Reel::drawBody(const WiredStep &wired) {
  const auto body = wired.step->body;
  glBindBuffer(GL_ARRAY_BUFFER, bodies_[body].points);
  glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, bodies_[body].index);
  for (const auto &[place, size, offset] : wired.aims) {
    glEnableVertexAttribArray(place);
    glVertexAttribPointer(place, size, GL_FLOAT, GL_FALSE, wired.stride, std::bit_cast<const void *>(offset));
  }
  const auto count = static_cast<GLsizei>(film_->bodies[body].index.size());
  glDrawElements(GL_TRIANGLES, count, GL_UNSIGNED_SHORT, nullptr);
  for (const auto &aim : wired.aims) glDisableVertexAttribArray(aim.place);
}

void Reel::drawAll(const Target &target) {
  film_->readMoment(film_->hardest, now_);
  beginFrame();
  for (const auto &wired : steps_) {
    now_[wired.step->power] = 1;
    play(wired, target);
  }
}

double Reel::millisecondsFor(const Target &target) {
  std::array<std::byte, 4> dot{};
  const auto timed = [&] {
    const auto begun = std::chrono::steady_clock::now();
    draw(film_->hardest, target);
    glReadPixels(0, 0, 1, 1, GL_RGBA, GL_UNSIGNED_BYTE, dot.data());
    return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - begun).count();
  };
  return std::min(timed(), timed());
}

std::optional<Size> Reel::fit(Size screen) {
  const auto dots = std::max(1.0, static_cast<double>(screen.wide) * screen.tall);
  const auto most = std::min(1.0, std::sqrt(kMostDots / dots));
  const auto tryOut = [this](Size size) {
    const auto texture = keepTexture({size.wide, size.tall, false, false, {}});
    const auto frame = keepFrame(texture);
    const auto took = millisecondsFor({frame, size});
    glDeleteFramebuffers(1, &frame);
    glDeleteTextures(1, &texture);
    return took;
  };
  const auto hasEnough = [dots, most](double by) {
    return by >= kSmall || dots * most * most * by * by >= kFewDots;
  };
  double took = 0;
  Size size{};
  for (const auto by : kSizes | std::views::filter(hasEnough)) {
    size = scaled(screen, most * by);
    took = tryOut(size);
    if (took < kFast) break;
  }
  const auto fits = took < kSlowest || tryOut(size) < kSlowest;
  warm_ = false;
  return fits ? std::optional(size) : std::nullopt;
}

void Reel::release() {
  for (const auto program : programs_) glDeleteProgram(program);
  for (const auto &[points, index] : bodies_) {
    glDeleteBuffers(1, &points);
    glDeleteBuffers(1, &index);
  }
  for (const auto &picture : pictures_) {
    glDeleteFramebuffers(1, &picture.frame);
    glDeleteTextures(1, &picture.texture);
  }
  programs_.clear();
  bodies_.clear();
  pictures_.clear();
  steps_.clear();
}

} // namespace kroma::film
