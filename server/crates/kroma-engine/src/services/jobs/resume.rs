use std::sync::Arc;
use std::time::Duration;

use super::{JobKey, JobManager};
use crate::model::Category;
use crate::state::SharedState;

const SETTLE: Duration = Duration::from_secs(300);

#[cfg(test)]
mod tests;

impl JobManager {
    /// Start again, once the server has settled, every pipeline stage whose
    /// last run a restart cut short, so the work it left pending does not wait
    /// for the stage's next schedule.
    pub fn resume_interrupted(self: Arc<Self>, state: SharedState) {
        let stages = self.cut_short_stages(&state.db);
        if stages.is_empty() {
            return;
        }
        tokio::spawn(async move {
            tokio::time::sleep(SETTLE).await;
            for job in stages {
                let _ = self.trigger(state.clone(), job, "resume");
            }
        });
    }

    fn cut_short_stages(&self, pool: &crate::db::Pool) -> Vec<JobKey> {
        let keys = crate::db::interrupted_jobs(pool).unwrap_or_default();
        keys.iter()
            .filter_map(|key| self.jobs.get_key_value(key.as_str()))
            .filter(|(_, job)| job.category == Category::Pipeline)
            .map(|(key, _)| *key)
            .collect()
    }
}
