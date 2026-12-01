use kroma::prelude::Permission;
use kroma::{Error, User};

/// Who manages requests: a grab and a free search are theirs to make.
pub(crate) const ACQUIRERS: &[Permission] = &[Permission::RequestsManage];

/// Who manages the library or requests: a title's rules, searches and blocklist
/// are theirs to read and act on.
pub(crate) const READERS: &[Permission] = &[Permission::LibraryManage, Permission::RequestsManage];

/// A 400 carrying `reason` as the error message.
pub(crate) fn bad(reason: impl std::fmt::Display) -> Error {
    Error::bad_request(reason.to_string())
}

/// `Ok` when `user` holds any of `roles`, or else manages settings.
pub(crate) fn require_any(user: &User, roles: &[Permission]) -> kroma::Result {
    match roles.iter().any(|role| user.can(*role)) {
        true => Ok(()),
        false => user.require(Permission::SettingsManage),
    }
}

/// Runs blocking work off the async runtime: its error answers 400 with the
/// message, a panic answers 500.
pub(crate) async fn run<T, F>(f: F) -> kroma::Result<T>
where
    F: FnOnce() -> anyhow::Result<T> + Send + 'static,
    T: Send + 'static,
{
    kroma::blocking(move || f().map_err(|e| bad(format!("{e:#}")))).await
}

#[cfg(test)]
pub(crate) mod test_support;

#[cfg(test)]
mod tests;
