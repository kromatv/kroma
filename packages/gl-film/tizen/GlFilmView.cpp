#include "Projector.h"
#include "Shelf.h"
#include "Showing.h"
#include "Starts.h"

#include "expo/AppDirectories.h"
#include "expo/ExpoModuleRegistry.h"
#include "expo/ModuleDefinition.h"
#include "expo/views/ViewDefinition.h"

#include <Ecore.h>

#include <memory>
#include <span>
#include <string>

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
    show();
  }

  void layoutMembers() override {
    ExpoView::layoutMembers();
    rntizen::setGeometry(image_, canvasRect());
    show();
  }

  void show() {
    const auto &rect = canvasRect();
    if (rect.width > 0 && rect.height > 0 && showing_.opens()) open({rect.width, rect.height});
    if (!projector_) return;
    evas_object_image_pixels_dirty_set(image_, EINA_TRUE);
    if (showing_.plays() && animator_ == nullptr) animator_ = ecore_animator_add(onTick, this);
  }

  void open(Size screen) {
    projector_ = Projector::open(image_, showing_.film(), screen);
    if (!projector_) dispatchEvent("onFail", folly::dynamic::object());
  }

  void draw() {
    if (!projector_) return;
    const auto second = showing_.second();
    projector_->draw(second);
    showing_.drawn(second, [this](const char *news) { dispatchEvent(news, folly::dynamic::object()); });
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
    if (view->projector_ && !view->showing_.isOver()) {
      evas_object_image_pixels_dirty_set(view->image_, EINA_TRUE);
      return ECORE_CALLBACK_RENEW;
    }
    view->animator_ = nullptr;
    return ECORE_CALLBACK_CANCEL;
  }

  Evas_Object *const image_;
  Showing showing_;
  std::unique_ptr<Projector> projector_;
  Ecore_Animator *animator_{nullptr};
};

class GlFilmModule final : public rntizen::expo::Module {
 public:
  rntizen::expo::ModuleDefinition definition() override {
    return rntizen::expo::ModuleDefinition("GlFilm")
        .function("keep", [](const rntizen::expo::Bytes &film) { return keepFilm(std::as_bytes(std::span(film.data))); })
        .function("drop", [](int film) { dropFilm(film); })
        .function("lostStarts", [] { return lostStarts(starts()); })
        .function("setLostStarts", [](int lost) { setLostStarts(starts(), lost); });
  }

 private:
  static std::string starts() {
    const auto &places = rntizen::expo::appDirectories();
    return startsFile(places.data, places.resource);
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
