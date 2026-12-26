#include "Projector.h"

#include <utility>

namespace kroma::film {

Evas_GL_API *evasGl = nullptr;

std::unique_ptr<Projector> Projector::open(Evas_Object *image, std::shared_ptr<const Film> film, Size screen) {
  auto *gl = film ? evas_gl_new(evas_object_evas_get(image)) : nullptr;
  if (gl == nullptr) return nullptr;
  auto projector = std::make_unique<Projector>(OnlyOpened{}, image, gl);
  return projector->begin(std::move(film), screen) ? std::move(projector) : nullptr;
}

Projector::Projector(OnlyOpened, Evas_Object *image, Evas_GL *gl) : image_(image), gl_(gl) {}

Projector::~Projector() {
  evas_object_image_native_surface_set(image_, nullptr);
  if (reel_ && enter()) reel_->release();
  dropSurface();
  if (context_ != nullptr) evas_gl_context_destroy(gl_, context_);
  evas_gl_free(gl_);
}

bool Projector::begin(std::shared_ptr<const Film> film, Size screen) {
  context_ = evas_gl_context_create(gl_, nullptr);
  if (context_ == nullptr || !keepSurface(screen)) return false;
  reel_ = Reel::open(std::move(film));
  const auto fitted = reel_ ? reel_->fit(screen) : std::nullopt;
  if (!fitted) return false;
  if (fitted->wide != screen.wide && !keepSurface(*fitted)) return false;
  Evas_Native_Surface native;
  if (evas_gl_native_surface_get(gl_, surface_, &native) == EINA_FALSE) return false;
  evas_object_image_size_set(image_, size_.wide, size_.tall);
  evas_object_image_native_surface_set(image_, &native);
  return true;
}

bool Projector::keepSurface(Size size) {
  dropSurface();
  auto *config = evas_gl_config_new();
  config->color_format = EVAS_GL_RGBA_8888;
  config->depth_bits = EVAS_GL_DEPTH_NONE;
  config->stencil_bits = EVAS_GL_STENCIL_NONE;
  surface_ = evas_gl_surface_create(gl_, config, size.wide, size.tall);
  evas_gl_config_free(config);
  size_ = size;
  return surface_ != nullptr && enter();
}

bool Projector::enter() {
  if (evas_gl_make_current(gl_, surface_, context_) == EINA_FALSE) return false;
  evasGl = evas_gl_context_api_get(gl_, context_);
  return evasGl != nullptr;
}

void Projector::dropSurface() {
  if (surface_ == nullptr) return;
  evas_gl_make_current(gl_, nullptr, nullptr);
  evas_gl_surface_destroy(gl_, surface_);
  surface_ = nullptr;
}

void Projector::draw(double second) {
  if (enter()) reel_->draw(second, {0, size_});
}

} // namespace kroma::film
