use std::fs::DirBuilder;
use std::io::ErrorKind;
use std::os::unix::fs::{DirBuilderExt, MetadataExt, PermissionsExt};
use std::path::{Path, PathBuf};

const OWNER_ONLY: u32 = 0o700;
const GROUP_OR_OTHER: u32 = 0o077;

pub(super) fn runtime_dir() -> Option<PathBuf> {
    let dir = match std::env::var_os("XDG_RUNTIME_DIR").filter(|dir| !dir.is_empty()) {
        Some(runtime) => PathBuf::from(runtime).join("kroma"),
        None => std::env::temp_dir().join(format!("kroma-{}", current_uid())),
    };
    private_dir(&dir)
}

pub(super) fn private_dir(dir: &Path) -> Option<PathBuf> {
    match DirBuilder::new().mode(OWNER_ONLY).create(dir) {
        Ok(()) => {}
        Err(error) if error.kind() == ErrorKind::AlreadyExists => {}
        Err(_) => return None,
    }
    let found = std::fs::symlink_metadata(dir).ok()?;
    let private = found.is_dir()
        && found.uid() == current_uid()
        && found.permissions().mode() & GROUP_OR_OTHER == 0;
    private.then(|| dir.to_path_buf())
}

fn current_uid() -> u32 {
    // SAFETY: `getuid` takes no arguments, touches no memory and cannot fail.
    unsafe { libc::getuid() }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::{MetadataExt, PermissionsExt, symlink};
    use std::path::PathBuf;

    use super::{current_uid, private_dir};

    fn scratch(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("kroma-runtime-dir-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir(&dir).unwrap();
        dir
    }

    #[test]
    fn a_new_directory_is_made_for_this_user_alone() {
        let dir = scratch("new").join("kroma");

        let made = private_dir(&dir).unwrap();

        let mode = std::fs::metadata(&made).unwrap().permissions().mode();
        let owner = std::fs::metadata(&made).unwrap().uid();
        assert_eq!(mode & 0o777, 0o700);
        assert_eq!(owner, current_uid());
    }

    #[test]
    fn a_directory_others_can_enter_is_refused() {
        let dir = scratch("open").join("kroma");
        std::fs::create_dir(&dir).unwrap();
        std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o777)).unwrap();

        let found = private_dir(&dir);

        assert_eq!(found, None);
    }

    #[test]
    fn a_link_in_place_of_the_directory_is_refused() {
        let root = scratch("link");
        let target = root.join("elsewhere");
        std::fs::create_dir(&target).unwrap();
        std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o700)).unwrap();
        symlink(&target, root.join("kroma")).unwrap();

        let found = private_dir(&root.join("kroma"));

        assert_eq!(found, None);
    }

    #[test]
    fn the_same_private_directory_is_found_again() {
        let dir = scratch("again").join("kroma");
        private_dir(&dir).unwrap();

        let found = private_dir(&dir);

        assert_eq!(found, Some(dir));
    }
}
