use std::process::Command;

const ALONE: &str = "KROMA_TEST_ALONE";

/// `test`, named by its whole path, again in a process of its own, for what a
/// process settles once or what is left of it. `None` in that process.
pub fn alone(test: &str) -> Option<Command> {
    if std::env::var_os(ALONE).is_some() {
        return None;
    }
    let mut again = Command::new(std::env::current_exe().expect("the running tests"));
    again.args(["--exact", test, "--nocapture"]).env(ALONE, "1");
    Some(again)
}

/// Whether the program `pid` is paused where it is, as a stop signal leaves it.
pub fn is_paused(pid: u32) -> bool {
    state(pid).starts_with(b"T")
}

/// Whether the program `pid` is there and has not ended.
pub fn is_alive(pid: u32) -> bool {
    !matches!(state(pid).first(), None | Some(b'Z'))
}

fn state(pid: u32) -> Vec<u8> {
    let said = Command::new("ps")
        .args(["-o", "state=", "-p"])
        .arg(pid.to_string())
        .output()
        .expect("run ps");
    said.stdout.trim_ascii().to_vec()
}
