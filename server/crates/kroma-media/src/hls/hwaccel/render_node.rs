//! The Linux render node VAAPI and QSV open.

use std::path::Path;
use std::sync::LazyLock;

// A host with several (an iGPU beside a card) names the one it means with
// `KROMA_RENDER_NODE`, because that choice belongs to an operator, not a probe.
const DEFAULT: &str = "/dev/dri/renderD128";

static NODE: LazyLock<String> =
    LazyLock::new(|| named(&std::env::var("KROMA_RENDER_NODE").unwrap_or_default()));

pub(super) fn path() -> &'static str {
    &NODE
}

fn named(asked: &str) -> String {
    match asked.trim() {
        "" => DEFAULT,
        node => node,
    }
    .to_owned()
}

pub(super) fn openable() -> Result<(), String> {
    openable_at(path())
}

// The render node is opened here rather than left to ffmpeg because the failure
// an operator has to act on - the service user is not in the group that owns it -
// is otherwise buried in a driver's own error text.
fn openable_at(node: &str) -> Result<(), String> {
    if !Path::new(node).exists() {
        return Err(format!("{node} does not exist"));
    }
    std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(node)
        .map(|_| ())
        .map_err(|e| refusal(node, &e))
}

fn refusal(node: &str, error: &std::io::Error) -> String {
    match error.kind() {
        std::io::ErrorKind::PermissionDenied => format!(
            "{node} is not readable by this user (on DSM, the package user must \
             join the `videodriver` group; in Docker, pass --device {node})"
        ),
        _ => format!("{node} could not be opened: {error}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_render_node_that_is_not_there_says_so_rather_than_failing_silently() {
        let why = openable_at("/dev/dri/renderD-nope").unwrap_err();

        assert!(why.contains("does not exist"), "{why}");
    }

    #[test]
    fn the_node_an_operator_names_is_taken_over_the_first_one() {
        let nodes = [" /dev/dri/renderD129\n", "  ", ""].map(named);

        assert_eq!(nodes, ["/dev/dri/renderD129", DEFAULT, DEFAULT]);
    }

    #[test]
    fn a_node_this_user_can_read_and_write_is_usable() {
        assert_eq!(openable_at("/dev/null"), Ok(()));
    }

    #[test]
    fn a_node_kept_from_this_user_says_which_group_opens_it() {
        let why = refusal(DEFAULT, &std::io::ErrorKind::PermissionDenied.into());

        assert!(why.contains("`videodriver` group"), "{why}");
    }

    #[test]
    fn a_node_that_opens_as_something_else_says_why() {
        let why = openable_at("/dev").unwrap_err();

        assert!(why.starts_with("/dev could not be opened: "), "{why}");
    }
}
