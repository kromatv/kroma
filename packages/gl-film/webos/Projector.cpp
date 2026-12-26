#include "Projector.h"

#include "Chip.h"

#include "include/core/SkColorSpace.h"
#include "include/gpu/ganesh/GrBackendSurface.h"
#include "include/gpu/ganesh/SkImageGanesh.h"
#include "include/gpu/ganesh/gl/GrGLBackendSurface.h"

#include <SDL3/SDL_video.h>

#include <bit>
#include <utility>

namespace kroma::film {

namespace {

constexpr GrGLenum kRgba8 = 0x8058;
constexpr GLuint kMostReads = 4;

/// With OpenGL ES 3 Skia leaves samplers on the units, which would rule over the film's own textures.
void clearSamplers() {
  using BindSampler = void (*)(GLuint, GLuint);
  static const auto bind = std::bit_cast<BindSampler>(SDL_GL_GetProcAddress("glBindSampler"));
  if (bind == nullptr) return;
  for (GLuint unit = 0; unit < kMostReads; ++unit) bind(unit, 0);
}

} // namespace

std::unique_ptr<Projector> Projector::open(GrDirectContext &skia, std::shared_ptr<const Film> film, Size screen) {
  auto projector = std::make_unique<Projector>(OnlyOpened{}, skia);
  clearSamplers();
  const bool isOpen = projector->begin(std::move(film), screen);
  skia.resetContext();
  return isOpen ? std::move(projector) : nullptr;
}

Projector::Projector(OnlyOpened, GrDirectContext &skia) : skia_(sk_ref_sp(&skia)) {}

Projector::~Projector() {
  if (reel_) reel_->release();
  glDeleteFramebuffers(1, &target_.frame);
  glDeleteTextures(1, &texture_);
  skia_->resetContext();
}

bool Projector::begin(std::shared_ptr<const Film> film, Size screen) {
  reel_ = Reel::open(std::move(film));
  const auto fitted = reel_ ? reel_->fit(screen) : std::nullopt;
  if (!fitted) return false;
  texture_ = keepTexture({fitted->wide, fitted->tall, false, false, {}});
  target_ = {keepFrame(texture_), *fitted};
  return true;
}

sk_sp<SkImage> Projector::draw(double second) {
  clearSamplers();
  reel_->draw(second, target_);
  skia_->resetContext();
  const GrGLTextureInfo info{.fTarget = GL_TEXTURE_2D, .fID = texture_, .fFormat = kRgba8};
  const auto [wide, tall] = target_.size;
  const auto texture = GrBackendTextures::MakeGL(wide, tall, skgpu::Mipmapped::kNo, info);
  return SkImages::BorrowTextureFrom(
      skia_.get(), texture, kBottomLeft_GrSurfaceOrigin, kRGBA_8888_SkColorType, kPremul_SkAlphaType, nullptr);
}

} // namespace kroma::film
