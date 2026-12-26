package expo.modules.fadedends

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FadedEndsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FadedEnds")

    View(FadedEndsView::class) {
      Prop("stops") { view: FadedEndsView, stops: List<FadeStop> -> view.stops = stops }
      Prop("ms") { view: FadedEndsView, ms: Int -> view.ms = ms.toLong() }
      Prop("fadesLeft") { view: FadedEndsView, fades: Boolean -> view.left.fade(fades) }
      Prop("fadesRight") { view: FadedEndsView, fades: Boolean -> view.right.fade(fades) }
    }
  }
}
