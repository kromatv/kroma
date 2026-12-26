#pragma once

#include <string>

namespace kroma::film {

/// For how many starts of the app in a row a film was not taken down as it should, as `file` holds it.
int lostStarts(const std::string &file);

/// On the disk once it returns: a driver can end the app, or the whole device, at any moment after.
void setLostStarts(const std::string &file, int starts);

/// A file for them in `folder`, of its own for each time that the app's package was put at `package`.
std::string startsFile(const std::string &folder, const std::string &package);

} // namespace kroma::film
