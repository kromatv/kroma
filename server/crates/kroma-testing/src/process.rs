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

/// Whether the program `pid` comes to a pause within ten seconds: a stop signal
/// takes hold a moment after it was sent, later on a busy machine.
pub fn comes_to_pause(pid: u32) -> bool {
    (0..500).any(|_| {
        let has_paused = is_paused(pid);
        if !has_paused {
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        has_paused
    })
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_program_that_pauses_later_is_waited_for() {
        let mut later = Command::new("sh")
            .args(["-c", "sleep 0.2; kill -STOP $$"])
            .spawn()
            .expect("run sh");

        let has_paused = comes_to_pause(later.id());

        later.kill().expect("end it");
        later.wait().expect("its end");
        assert!(has_paused);
    }
}
