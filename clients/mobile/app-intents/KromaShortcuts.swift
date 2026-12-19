import AppIntents

struct KromaShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: PlayTitleIntent(),
      phrases: [
        "Play \(\.$target) on \(.applicationName)",
        "Watch \(\.$target) on \(.applicationName)",
        "Play something on \(.applicationName)",
      ],
      shortTitle: "Play",
      systemImageName: "play.fill"
    )
    AppShortcut(
      intent: OpenTitleIntent(),
      phrases: [
        "Open \(\.$target) in \(.applicationName)",
        "Show \(\.$target) in \(.applicationName)",
        "Find a title in \(.applicationName)",
      ],
      shortTitle: "Open a Title",
      systemImageName: "film"
    )
    AppShortcut(
      intent: ClearWatchedDownloadsIntent(),
      phrases: [
        "Delete watched downloads in \(.applicationName)",
        "Clean up downloads in \(.applicationName)",
      ],
      shortTitle: "Delete Watched Downloads",
      systemImageName: "trash"
    )
  }
}
