#include "Projector.h"
#include "Shelf.h"
#include "Showing.h"
#include "Starts.h"

#include "expo/AppDirectories.h"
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
#include <string>

namespace kroma::film {

namespace {

class GlFilmView final : public rnwebos::expo::ExpoView {
 public:
  using ExpoView::ExpoView;

  ~GlFilmView() override {
    rest();
  }

  void setFilm(const folly::dynamic &number) {
    showing_.setFilm(number);
    projector_.reset();
  }

  void setBegun(const folly::dynamic &time) {
    showing_.setBegun(time);
  }

  void setMayEnd(const folly::dynamic &mayEnd) {
    showing_.setMayEnd(mayEnd);
  }

 private:
  void didUpdateProps() override {
    if (showing_.plays() && !frames_) {
      frames_ = rnwebos::MainLoop::get().addFrameCallback([this](auto) { onFrame(); });
    }
    invalidate();
  }

  int contentLayers() const override {
    return 1;
  }

  void drawContent(SkCanvas &canvas, float alpha) override {
    const auto [wide, tall] = pixelSize();
    if (wide <= 0 || tall <= 0) return;
    if (showing_.opens()) open(canvas, {wide, tall});
    if (!projector_) return;
    const auto second = showing_.second();
    SkPaint paint;
    paint.setAlphaf(alpha);
    const auto whole = SkRect::MakeWH(static_cast<float>(wide), static_cast<float>(tall));
    canvas.drawImageRect(projector_->draw(second), whole, SkSamplingOptions(SkFilterMode::kLinear), &paint);
    showing_.drawn(second, [this](const char *news) { dispatchEvent(news, folly::dynamic::object()); });
  }

  void open(SkCanvas &canvas, Size screen) {
    auto *recording = canvas.recordingContext();
    auto *skia = recording != nullptr ? recording->asDirectContext() : nullptr;
    if (skia != nullptr) projector_ = Projector::open(*skia, showing_.film(), screen);
    if (!projector_) dispatchEvent("onFail", folly::dynamic::object());
  }

  void onFrame() {
    if (showing_.isOver()) {
      rest();
    } else {
      invalidate();
    }
  }

  void rest() {
    if (frames_) rnwebos::MainLoop::get().removeFrameCallback(*frames_);
    frames_.reset();
  }

  Showing showing_;
  std::unique_ptr<Projector> projector_;
  std::optional<rnwebos::MainLoop::Id> frames_;
};

class GlFilmModule final : public rnwebos::expo::Module {
 public:
  rnwebos::expo::ModuleDefinition definition() override {
    return rnwebos::expo::ModuleDefinition("GlFilm")
        .function("keep", [](const rnwebos::expo::Bytes &film) { return keepFilm(std::as_bytes(std::span(film.data))); })
        .function("drop", [](int film) { dropFilm(film); })
        .function("lostStarts", [] { return lostStarts(starts()); })
        .function("setLostStarts", [](int lost) { setLostStarts(starts(), lost); });
  }

 private:
  static std::string starts() {
    const auto &places = rnwebos::expo::appDirectories();
    return startsFile(places.data, places.resource);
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
