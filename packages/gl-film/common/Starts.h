#pragma once

#include <chrono>
#include <string>

namespace kroma::film {

/// For how many starts of the app in a row a film was not taken down as it should, as `file` holds it.
int lostStarts(const std::string &file);

/// For how long an app has to go on before a film did it no harm.
inline constexpr std::chrono::milliseconds kLivedOn{2000};

/// On the disk once it returns: a driver can end the app, or the whole device, at any moment after.
/// None is only kept after `lived`, when no other number came: an app that crashes is still told that it
/// leaves the screen, and would take that for somebody who left. One thread at a time may call it.
void setLostStarts(const std::string &file, int starts, std::chrono::milliseconds lived = kLivedOn);

/// A file for them in `folder`, of its own for each time that the app's package was put at `package`.
std::string startsFile(const std::string &folder, const std::string &package);

} // namespace kroma::film
