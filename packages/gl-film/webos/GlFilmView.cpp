#include "Projector.h"
#include "Shelf.h"
#include "Timeline.h"

#include "expo/ExpoModuleRegistry.h"
#include "expo/ModuleDefinition.h"
#include "expo/views/ViewDefinition.h"
#include "platform/MainLoop.h"

#include "include/core/SkCanvas.h"
#include "include/core/SkPaint.h"
#include "include/gpu/ganesh/GrRecordingContext.h"

#include <memory>
#include <optional>
#include <span>

namespace kroma::film {

namespace {

class GlFilmView final : public rnwebos::expo::ExpoView {
 public:
  using ExpoView::ExpoView;

  ~GlFilmView() override {
    rest();
  }

  void setFilm(const folly::dynamic &value) {
    film_ = filmOf(value.isNumber() ? static_cast<int>(value.asDouble()) : 0);
    projector_.reset();
    isOpened_ = false;
  }

  void setBegun(const folly::dynamic &value) {
    timeline_.cue(value.isNumber() ? value.asDouble() : 0);
    isOver_ = false;
  }

  void setMayEnd(const folly::dynamic &value) {
    if (value.isBool() && value.getBool()) timeline_.letEnd();
  }

 protected:
  void didUpdateProps() override {
    if (timeline_.plays() && !isOver_ && !frames_) {
      frames_ = rnwebos::MainLoop::get().addFrameCallback([this](auto) { onFrame(); });
    }
    invalidate();
  }

  int contentLayers() const override {
    return 1;
  }

  void drawContent(SkCanvas &canvas, float alpha) override {
    const auto [wide, tall] = pixelSize();
    if (!film_ || wide <= 0 || tall <= 0) return;
    if (!isOpened_) open(canvas, {wide, tall});
    if (!projector_) return;
    const auto second = film_->secondAt(timeline_.played());
    SkPaint paint;
    paint.setAlphaf(alpha);
    const auto whole = SkRect::MakeWH(static_cast<float>(wide), static_cast<float>(tall));
    canvas.drawImageRect(projector_->draw(second), whole, SkSamplingOptions(SkFilterMode::kLinear), &paint);
    tell(second);
  }

 private:
  void open(SkCanvas &canvas, Size screen) {
    isOpened_ = true;
    isShown_ = false;
    auto *recording = canvas.recordingContext();
    auto *skia = recording != nullptr ? recording->asDirectContext() : nullptr;
    if (skia != nullptr) projector_ = Projector::open(*skia, film_, screen);
    if (!projector_) dispatchEvent("onFail", folly::dynamic::object());
  }

  void tell(double second) {
    if (!isShown_) {
      isShown_ = true;
      dispatchEvent("onReady", folly::dynamic::object());
    }
    if (second < film_->seconds || isOver_) return;
    isOver_ = true;
    dispatchEvent("onEnd", folly::dynamic::object());
  }

  void onFrame() {
    if (isOver_) {
      rest();
    } else {
      invalidate();
    }
  }

  void rest() {
    if (frames_) rnwebos::MainLoop::get().removeFrameCallback(*frames_);
    frames_.reset();
  }

  Timeline timeline_;
  std::unique_ptr<Projector> projector_;
  std::optional<rnwebos::MainLoop::Id> frames_;
  std::shared_ptr<const Film> film_;
  bool isOpened_{false};
  bool isShown_{false};
  bool isOver_{false};
};

class GlFilmModule final : public rnwebos::expo::Module {
 public:
  rnwebos::expo::ModuleDefinition definition() override {
    return rnwebos::expo::ModuleDefinition("GlFilm")
        .function("keep", [](const rnwebos::expo::Bytes &film) { return keepFilm(std::as_bytes(std::span(film.data))); })
        .function("drop", [](int film) { dropFilm(film); });
  }
};

} // namespace

} // namespace kroma::film

RN_WEBOS_EXPO_MODULE(GlFilm, kroma::film::GlFilmModule);
RN_WEBOS_EXPO_VIEW(rnwebos::expo::ViewDefinition<kroma::film::GlFilmView>("GlFilm")
                       .prop("film", &kroma::film::GlFilmView::setFilm)
                       .prop("begun", &kroma::film::GlFilmView::setBegun)
                       .prop("mayEnd", &kroma::film::GlFilmView::setMayEnd)
                       .events({"onReady", "onEnd", "onFail"}));
