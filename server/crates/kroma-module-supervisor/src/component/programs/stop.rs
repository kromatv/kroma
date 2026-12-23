use std::time::Instant;

use super::{Outcome, POLL, Programs, STOP_GRACE, signal};

impl Programs {
    pub(in crate::component) fn stop_all(&self) {
        let every: Vec<u64> = self.children().keys().copied().collect();
        self.stop(&every);
    }

    pub(super) fn stop(&self, ids: &[u64]) {
        let running = self.running(ids);
        if running.is_empty() {
            return;
        }
        for (_, pid) in &running {
            signal(*pid, libc::SIGTERM);
        }
        let deadline = Instant::now() + STOP_GRACE;
        while Instant::now() < deadline && !self.running(ids).is_empty() {
            std::thread::sleep(POLL);
        }
        for (_, pid) in self.running(ids) {
            signal(pid, libc::SIGKILL);
        }
        let _ = self.running(ids);
    }

    pub(super) fn running(&self, ids: &[u64]) -> Vec<(u64, u32)> {
        let mut alive = Vec::new();
        let mut ended = Vec::new();
        {
            let mut children = self.children();
            for id in ids {
                let Some(spawned) = children.get_mut(id) else {
                    continue;
                };
                match spawned.poll() {
                    Ok(Outcome::Ended(_)) => {}
                    Ok(Outcome::JustEnded(_)) => ended.push(*id),
                    Ok(Outcome::Running) | Err(_) => alive.push((*id, spawned.pid)),
                }
            }
        }
        for id in ended {
            self.note_ended(id);
        }
        alive
    }
}

impl Drop for Programs {
    fn drop(&mut self) {
        self.stop_all();
    }
}
