#include "Projector.h"
#include "Shelf.h"
#include "Timeline.h"

#include "expo/ExpoModuleRegistry.h"
#include "expo/ModuleDefinition.h"
#include "expo/views/ViewDefinition.h"

#include <Ecore.h>

#include <memory>
#include <span>

namespace kroma::film {

namespace {

class GlFilmView final : public rntizen::expo::ExpoView {
 public:
  GlFilmView(Evas *evas, facebook::react::Tag tag) : ExpoView(evas, tag), image_(evas_object_image_filled_add(evas)) {
    evas_object_image_alpha_set(image_, EINA_TRUE);
    evas_object_image_pixels_get_callback_set(image_, onPixels, this);
    addMember(image_, true);
  }

  ~GlFilmView() override {
    rest();
    evas_object_image_pixels_get_callback_set(image_, nullptr, nullptr);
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
    show();
  }

  void layoutMembers() override {
    ExpoView::layoutMembers();
    rntizen::setGeometry(image_, canvasRect());
    show();
  }

 private:
  void show() {
    const auto &rect = canvasRect();
    if (film_ && !isOpened_ && rect.width > 0 && rect.height > 0) open({rect.width, rect.height});
    if (!projector_) return;
    evas_object_image_pixels_dirty_set(image_, EINA_TRUE);
    if (timeline_.plays() && !isOver_ && animator_ == nullptr) animator_ = ecore_animator_add(onTick, this);
  }

  void open(Size screen) {
    isOpened_ = true;
    isShown_ = false;
    projector_ = Projector::open(image_, film_, screen);
    if (!projector_) dispatchEvent("onFail", folly::dynamic::object());
  }

  void draw() {
    if (!projector_) return;
    const auto second = film_->secondAt(timeline_.played());
    projector_->draw(second);
    if (!isShown_) {
      isShown_ = true;
      dispatchEvent("onReady", folly::dynamic::object());
    }
    if (second < film_->seconds || isOver_) return;
    isOver_ = true;
    dispatchEvent("onEnd", folly::dynamic::object());
  }

  void rest() {
    if (animator_ != nullptr) ecore_animator_del(animator_);
    animator_ = nullptr;
  }

  static void onPixels(void *view, Evas_Object *) {
    static_cast<GlFilmView *>(view)->draw();
  }

  static Eina_Bool onTick(void *data) {
    auto *view = static_cast<GlFilmView *>(data);
    if (view->projector_ && !view->isOver_) {
      evas_object_image_pixels_dirty_set(view->image_, EINA_TRUE);
      return ECORE_CALLBACK_RENEW;
    }
    view->animator_ = nullptr;
    return ECORE_CALLBACK_CANCEL;
  }

  Evas_Object *const image_;
  Timeline timeline_;
  std::unique_ptr<Projector> projector_;
  Ecore_Animator *animator_{nullptr};
  std::shared_ptr<const Film> film_;
  bool isOpened_{false};
  bool isShown_{false};
  bool isOver_{false};
};

class GlFilmModule final : public rntizen::expo::Module {
 public:
  rntizen::expo::ModuleDefinition definition() override {
    return rntizen::expo::ModuleDefinition("GlFilm")
        .function("keep", [](const rntizen::expo::Bytes &film) { return keepFilm(std::as_bytes(std::span(film.data))); })
        .function("drop", [](int film) { dropFilm(film); });
  }
};

} // namespace

} // namespace kroma::film

RN_TIZEN_EXPO_MODULE(GlFilm, kroma::film::GlFilmModule);
RN_TIZEN_EXPO_VIEW(rntizen::expo::ViewDefinition<kroma::film::GlFilmView>("GlFilm")
                       .prop("film", &kroma::film::GlFilmView::setFilm)
                       .prop("begun", &kroma::film::GlFilmView::setBegun)
                       .prop("mayEnd", &kroma::film::GlFilmView::setMayEnd)
                       .events({"onReady", "onEnd", "onFail"}));
