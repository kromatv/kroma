use std::process::Child;
use std::sync::Arc;

use super::capture::{capture, Captured};
use super::written::{released, Releasing};

pub(super) enum State {
    Running(Child),
    Ended(i32),
}

pub(super) struct Spawned {
    pub state: State,
    pub stdout: Arc<Captured>,
    pub stderr: Arc<Captured>,
    pub pid: u32,
    releasing: Option<Releasing>,
}

pub(super) enum Outcome {
    Running,
    JustEnded(i32),
    Ended(i32),
}

impl Spawned {
    pub fn of(mut child: Child) -> Self {
        Self {
            pid: child.id(),
            stdout: child.stdout.take().map(capture).unwrap_or_default(),
            stderr: child.stderr.take().map(capture).unwrap_or_default(),
            releasing: Some(released(child.id())),
            state: State::Running(child),
        }
    }

    pub fn streams(&self) -> (Arc<Captured>, Arc<Captured>) {
        (Arc::clone(&self.stdout), Arc::clone(&self.stderr))
    }

    pub fn poll(&mut self) -> Result<Outcome, String> {
        let running = match &mut self.state {
            State::Ended(code) => return Ok(Outcome::Ended(*code)),
            State::Running(running) => running,
        };
        let Some(status) = running.try_wait().map_err(|error| error.to_string())? else {
            return Ok(Outcome::Running);
        };
        let code = status.code().unwrap_or(-1);
        self.state = State::Ended(code);
        drop(self.releasing.take());
        Ok(Outcome::JustEnded(code))
    }
}
