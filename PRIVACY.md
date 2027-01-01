# KROMA Privacy Policy

**Last updated: 25 December 2026**

KROMA is a client for a media server **you** run. It is not a streaming service:
we host no catalogue, we hold no account for you, and the films and series you
watch are on hardware you control. This policy describes the KROMA apps: the TV
apps for LG webOS and Samsung Tizen, the Apple TV and Android TV apps, the mobile
and desktop apps, and the web client.

## The short version

**The apps collect nothing for us.** KROMA contains no analytics of its own, no
advertising and no tracking of any kind. There is no KROMA account to create, so
there is nothing for us to hold. The app talks to the server you point it at,
and (unless you sign in) to nothing else at all, with one exception for
casting: Google's own code finds a Chromecast, as described
[below](#what-the-app-connects-to).

**Your server counts itself among the KROMA installs running in the world, and
you can stop it.** The server software sends us a single anonymous payload a
day: a random identifier that server minted for itself, its version and
platform, how many devices used it in the last week, which languages those
devices asked for, which official modules are on, how many accounts it has and
how many titles are in its library. It carries no name, no address and no title,
and it comes from the server, never from this app.

Admin → General → Privacy holds three switches, on by default. The first is the
whole thing. Under it, *what this server runs* and *how much of it there is* can
each be dropped on their own, and a part you switch off is left out of the
payload rather than sent empty. Every field is listed in
[`docs/anonymous-stats.md`](docs/anonymous-stats.md), the numbers are published
at [kroma.tv/stats](https://kroma.tv/stats) and readable as raw JSON at
`stats.kroma.tv/v1/stats`, and the server prints the exact payload in its own
job log before sending it.

Crash reporting is **off by default**. If you turn it on, a crash sends a stack
trace and your app build and device model to **your own KROMA server** and to
nowhere else. We never receive it: there is no KROMA-operated sink, and the
report carries nothing that identifies you beyond the device model already needed
to read your library.

## What the app connects to

**1. Your KROMA server.** The address you type on the connection screen, or one
the app finds by looking for a server on your own local network. Everything the
app shows you (your libraries, your profiles, your viewing progress) comes from
there and goes back there. That server is yours; how it handles your data is
governed by whoever operates it, which is normally you. If its operator has a
KROMA+ licence, the connection may cross a relay we run when you are away from
home. It is encrypted between the app and the server, so the relay sees the
address you connect from, for as long as you are connected, and a number of
bytes. [kroma.tv/privacy](https://kroma.tv/privacy#plus) says what is kept.

**2. Artwork hosts, if your server uses them.** Posters and backdrops are
addresses supplied by *your* server. If it stores absolute links to a metadata
provider (The Movie Database, for example), your device fetches those images
directly from that provider, which sees the request the same way any image
request is seen. A server that stores its artwork locally produces no such
request.

**3. GitHub, on the desktop app only.** The desktop app checks for its own
updates when it starts and every six hours after that, by fetching a release file
from GitHub. GitHub therefore sees the request's IP address and user-agent. The
TV, mobile and web clients do not do this.

**4. Google, for casting, in the mobile app and in Chrome.** The mobile app finds a
Chromecast with Google's own Cast library. On Android, that library reports to
Google how casting is used: that it looked for a device, that a session began or
ended, the model of the phone, and the name and version of the app. Google
[says](https://developers.google.com/cast/docs/android_sender/data_disclosure)
that these reports hold nothing that can be traced back to a person, and lets
neither you nor us switch them off. On iPhone and iPad, we switch the library's
diagnostics off. In Chrome and the browsers built on it, the web client loads
Google's casting script from `www.gstatic.com`, so Google sees that request the
way any request is seen.

Three things your **server** reaches, which are its connections and not the app's.
It fetches the official module catalog from `modules.kroma.tv` at every start, so
an installed module can be kept up to date; an operator can turn that off in
Admin → Modules. Unless the switch above has been turned off, it posts the
anonymous statistics described above to `stats.kroma.tv`. And while the feature
"On screen" is on, it fetches a list of film music from GitHub, at most once a
week. That list is one file, the same for every server, and the songs are
recognised on your server, so nothing says which films you have.

The typefaces are bundled inside the app rather than fetched from a font CDN, so
a television with no route to the internet runs KROMA normally against a server
on its own network, and no third party is told that you launched it. Beyond the
update check and the relay above, the app contacts no KROMA-operated service in
the course of normal use.

## What is stored on your device

Locally, on the device itself, so the app can start where you left it:

- the addresses of servers you have added, and which one is active
- the profiles you have paired on this device, and the session token each one
  uses to talk to its server
- your language, subtitle and playback preferences
- a random identifier that lets a phone recognise this television when you cast
  to it

None of this is transmitted to us. Uninstalling the app removes all of it.

## Notifications (mobile app only)

If you enable notifications in the mobile app, it exchanges the push token issued
by Apple or Google for a **grant** at `push.kroma.tv`, a sealed capability that
names one device and can do exactly one thing: deliver a notification to it. Your
server is given the grant, never the token, so a KROMA server never learns your
device's push address, and neither the grant nor our rate-limit records can be
read back into one. The KROMA+ relay aside, this is the only KROMA-operated
service any app contacts, it is used only when you turn notifications on, and it carries no information about
what you watch. The TV apps do not use it.

## Children

KROMA ships no content of its own and offers nothing for sale. What a profile can
see is decided on your server, which supports per-profile PIN locks.

## Your rights

Your data is in two places, both of which you control: this device, and your
server. Uninstalling the app clears the first. For the second, you delete your
own account, with its watch history, from your profile in the app or on your
server's web page, as [the mobile guide](docs/setup/mobile.md#delete-your-account)
shows. The operator of that server (normally you) decides what else is kept and
can delete it.

Unless you switched anonymous statistics off, we hold one row naming your server
by a random identifier, on the basis of our legitimate interest in knowing what
is running. You can object with that same switch, at once and without giving a
reason, read the exact payload in your server's own job log, and erase the row
yourself with the identifier shown in Admin → General → Privacy:

```
curl -X POST https://stats.kroma.tv/v1/forget \
  -H 'content-type: application/json' \
  -d '{"id":"<the identifier from your admin page>"}'
```

Turn the switch off before erasing: a server still reporting writes the row again
the next day. Or write to privacy@kroma.tv and we will do it. The compliance
record, including the legal basis, the processors and the retention periods, is
[`docs/anonymous-stats-gdpr.md`](docs/anonymous-stats-gdpr.md). You have the
right to complain to a supervisory authority: in Switzerland the FDPIC, in the EU
the authority for your country.

If you switched it off before its first report, we hold nothing about you at all.

## Changes to this policy

Material changes will be published here with a new date above. The version in
force is the one published at the time you use the app.

## Contact

privacy@kroma.tv
