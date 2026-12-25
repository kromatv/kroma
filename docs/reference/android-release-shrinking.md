# Android: what the release build strips

Why a library that works in a development build can close the released app, and
what the phone app does about WorkManager. Each fact names its source. Read
2026-12-25.

## Sources

- **AGP-9**: Android Gradle plugin 9.0 release notes, the table of changed
  defaults, <https://developer.android.com/build/releases/agp-9-0-0-release-notes>.
- **RULES**: the `proguard.txt` inside each library, from
  `https://dl.google.com/android/maven2/androidx/`: `work-runtime` 2.7.1 and
  2.12.0, `room-runtime` 2.2.5 and 2.6.1, `room-runtime-android` 2.7.0.
- **GLANCE**: the `glance-appwidget` 1.2.0 POM, same repository.
- **APK**: the phone app of v0.1.39, v0.1.40 and the canary 0.1.41-canary.3673286,
  each opened on an Android 15 emulator.

## R8 and constructors

- A release build runs R8, a development build does not
  (`android.enableMinifyInReleaseBuilds=true` in Expo's template).
- Since version 9 of the Android Gradle plugin, `-keep class A` no longer keeps
  the constructor of `A`. The rule has to say `-keep class A { <init>(); }`.
  (AGP-9)
- A library whose rules are older than that loses the constructor of a class it
  creates by name, and fails when it does. Nothing in the build says so.

## WorkManager: 2.12.0

- Glance, which draws the home screen widgets, brings WorkManager 2.7.1, and
  that brings Room 2.2.5. (GLANCE)
- The rules of both keep their classes without a constructor: `RoomDatabase` in
  Room up to 2.6.1, `InputMerger` in WorkManager 2.7.1. (RULES)
- WorkManager opens its database before the first screen, from the provider of
  AndroidX Startup. Without the constructor the app closes at launch with
  `Failed to create an instance of androidx.work.impl.WorkDatabase`. v0.1.39,
  which has no widgets, opens; v0.1.40 and the canary close. (APK)
- `packages/widgets/android/build.gradle` therefore names WorkManager 2.12.0,
  though no code there calls it. It brings Room 2.7.0, and both name their
  constructors. (RULES) The line can go once Glance itself asks for a
  WorkManager that brings Room 2.7.0 or later.
