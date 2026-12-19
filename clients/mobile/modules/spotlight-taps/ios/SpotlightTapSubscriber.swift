import CoreSpotlight
import ExpoAppIntents
import ExpoModulesCore

/// Opens the title a tapped Spotlight result stands for. The app's results carry
/// the catalog id of their title, and the app answers it as it answers Siri's
/// ask to open that title, whether the tap launched it or found it running.
public final class SpotlightTapSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    continue userActivity: NSUserActivity,
    restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
  ) -> Bool {
    guard userActivity.activityType == CSSearchableItemActionType,
      let id = userActivity.userInfo?[CSSearchableItemActivityIdentifier] as? String
    else {
      return false
    }
    Task {
      await AppIntentDispatcher.shared.dispatch(name: "openTitle", params: ["id": .string(id)])
    }
    return true
  }
}
