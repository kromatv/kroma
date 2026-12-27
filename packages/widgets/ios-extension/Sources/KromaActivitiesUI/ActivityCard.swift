import SwiftUI

struct ActivityCard: View {
  let activity: ShownActivity

  var body: some View {
    HStack(spacing: 14) {
      ActivityPictureView(activity: activity, height: activity.isRemote ? 112 : 96)
      VStack(alignment: .leading, spacing: activity.isRemote ? 6 : 10) {
        HStack(spacing: 12) {
          ActivityTitles(activity: activity)
          Spacer(minLength: 0)
          ActivityCorner(activity: activity)
        }
        if activity.isRemote {
          RemoteControls(activity: activity)
        } else {
          ActivityProgress(activity: activity)
        }
      }
    }
    .padding(14)
  }
}
