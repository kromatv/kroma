pub(super) fn canonical(path: &str) -> String {
    kroma::host::files::canonical(path).unwrap_or_else(|| path.to_string())
}
