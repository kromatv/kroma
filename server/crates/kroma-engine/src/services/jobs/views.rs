//! The API read models for the job console, split out of [`super`] to keep the
//! manager file focused; same-module privacy lets them read its private state.

use time::OffsetDateTime;

use super::journal::LINES_SHOWN;
use super::{now_local, Cron, JobKey, JobManager, RunHandle, RUNS_KEPT};
use crate::db;
use crate::model::{JobDetail, JobInfo, JobLog, JobRun};
use crate::state::SharedState;

impl JobManager {
    /// In registration order: the built-ins first, then the remote module jobs.
    pub fn list(&self, state: &SharedState) -> Vec<JobInfo> {
        let now = now_local(state);
        let mut latest = db::latest_job_runs(&state.db).unwrap_or_default();
        let remote = self.remote_order.read().unwrap().clone();
        self.order
            .iter()
            .copied()
            .chain(remote)
            .filter_map(|job| self.info_for(now, job, latest.remove(job.as_str())))
            .collect()
    }

    pub fn detail(&self, state: &SharedState, job: JobKey) -> Option<JobDetail> {
        let now = now_local(state);
        let runs = db::list_job_runs(&state.db, job.as_str(), RUNS_KEPT).unwrap_or_default();
        let info = self.info_for(now, job, runs.first().cloned())?;
        Some(JobDetail { info, runs })
    }

    /// A run's last lines, oldest first: from memory while it runs, so lines
    /// not yet written are there too, and from the database once it ended.
    pub fn run_logs(&self, pool: &db::Pool, run_id: &str) -> anyhow::Result<Vec<JobLog>> {
        let running = self.running.read().unwrap();
        let handle = running.values().find(|h| h.run_id == run_id).cloned();
        drop(running);
        match handle {
            Some(handle) => Ok(handle.journal.recent()),
            None => db::list_job_logs(pool, run_id, LINES_SHOWN),
        }
    }

    fn info_for(
        &self,
        now: OffsetDateTime,
        job: JobKey,
        last_run: Option<JobRun>,
    ) -> Option<JobInfo> {
        let st = self.schedules.read().unwrap().get(&job).cloned()?;

        let (category, default_schedule) = match self.jobs.get(&job) {
            Some(b) => (b.category, b.schedule.map(str::to_string)),
            None => {
                let remote = self.remote.read().unwrap();
                let r = remote.get(job.as_str())?;
                (r.category, r.schedule.clone())
            }
        };

        let next_run_at = st
            .schedule
            .as_deref()
            .filter(|_| st.enabled)
            .and_then(|e| Cron::parse(e).ok())
            .and_then(|c| c.next_after(now))
            .map(|t| t.unix_timestamp() * 1000);

        let running = self.running.read().unwrap().get(&job).cloned();
        let (progress_done, progress_total) = progress_of(running.as_deref());

        Some(JobInfo {
            key: job.as_str().to_string(),
            name: format!("jobs.{}.name", job.as_str()),
            description: format!("jobs.{}.desc", job.as_str()),
            category,
            schedule: st.schedule.clone(),
            default_schedule,
            customized: st.customized,
            enabled: st.enabled,
            running: running.is_some(),
            run_id: running.as_ref().map(|h| h.run_id.clone()),
            progress_done,
            progress_total,
            next_run_at,
            last_run,
        })
    }
}

fn progress_of(running: Option<&RunHandle>) -> (Option<i64>, Option<i64>) {
    running.map_or((None, None), |h| {
        let (done, total) = h.progress();
        (Some(done), Some(total))
    })
}

#[cfg(test)]
mod tests {
    use crate::test_support::test_state;

    const KNOWN: &str = "cache.cleanup";

    #[test]
    fn lists_every_registered_job() {
        let state = test_state();
        let infos = state.jobs.list(&state);
        assert!(!infos.is_empty(), "the built-ins are registered at startup");
        assert!(
            infos.iter().any(|i| i.key == KNOWN),
            "{:?}",
            infos.iter().map(|i| &i.key).collect::<Vec<_>>()
        );
    }

    #[test]
    fn names_jobs_by_i18n_key_rather_than_in_english() {
        let state = test_state();
        for info in state.jobs.list(&state) {
            assert_eq!(info.name, format!("jobs.{}.name", info.key));
            assert_eq!(info.description, format!("jobs.{}.desc", info.key));
        }
    }

    #[test]
    fn reports_nothing_running_on_a_quiet_server() {
        let state = test_state();
        for info in state.jobs.list(&state) {
            assert!(!info.running);
            assert!(info.run_id.is_none());
            // None rather than 0/0: the console renders a bar whenever it has numbers.
            assert!(info.progress_done.is_none());
            assert!(info.progress_total.is_none());
        }
    }

    #[test]
    fn schedules_a_next_run_for_an_enabled_job() {
        let state = test_state();
        let info = state
            .jobs
            .list(&state)
            .into_iter()
            .find(|i| i.key == KNOWN)
            .unwrap();
        assert!(info.enabled, "built-ins start enabled");
        let ahead = info.next_run_at.unwrap() - crate::services::jobs::now_ms();
        assert!(
            (0..=86_400_000).contains(&ahead),
            "a daily job fires within a day: {ahead} ms"
        );
        assert!(!info.customized, "and says so until an admin changes it");
    }

    #[test]
    fn a_disabled_job_has_no_next_run() {
        let state = test_state();
        let job = state.jobs.resolve(KNOWN).unwrap();
        state
            .jobs
            .update_schedule(&state.db, job, None, Some(false))
            .unwrap();

        let info = state
            .jobs
            .list(&state)
            .into_iter()
            .find(|i| i.key == KNOWN)
            .unwrap();
        assert!(!info.enabled);
        assert!(info.next_run_at.is_none());
        assert!(info.customized, "an admin touched it");
    }

    #[test]
    fn an_unparseable_schedule_yields_no_next_run_rather_than_an_error() {
        let state = test_state();
        let job = state.jobs.resolve(KNOWN).unwrap();
        // `update_schedule` rejects invalid cron, so the only holdable value is None.
        state
            .jobs
            .update_schedule(&state.db, job, Some(None), None)
            .unwrap();

        let info = state
            .jobs
            .list(&state)
            .into_iter()
            .find(|i| i.key == KNOWN)
            .unwrap();
        assert!(info.schedule.is_none());
        assert!(info.next_run_at.is_none());
    }

    #[test]
    fn keeps_the_builtin_default_alongside_an_admins_override() {
        let state = test_state();
        let job = state.jobs.resolve(KNOWN).unwrap();
        state
            .jobs
            .update_schedule(&state.db, job, Some(Some("0 5 * * *".into())), None)
            .unwrap();

        let info = state
            .jobs
            .list(&state)
            .into_iter()
            .find(|i| i.key == KNOWN)
            .unwrap();
        assert_eq!(info.schedule.as_deref(), Some("0 5 * * *"));
        assert!(info.default_schedule.is_some());
        assert_ne!(info.schedule, info.default_schedule);
    }

    #[test]
    fn the_list_and_the_detail_carry_a_job_s_newest_run() {
        let state = test_state();
        let job = state.jobs.resolve(KNOWN).unwrap();
        crate::db::insert_job_run(&state.db, "old", KNOWN, "manual", 10).unwrap();
        crate::db::insert_job_run(&state.db, "new", KNOWN, "schedule", 20).unwrap();

        let listed = state.jobs.list(&state).into_iter().find(|i| i.key == KNOWN);
        let detail = state.jobs.detail(&state, job).unwrap();

        let newest = |run: Option<crate::model::JobRun>| run.map(|r| r.id);
        assert_eq!(newest(listed.unwrap().last_run).as_deref(), Some("new"));
        assert_eq!(newest(detail.info.last_run).as_deref(), Some("new"));
    }

    #[test]
    fn detail_carries_the_info_plus_an_empty_history() {
        let state = test_state();
        let job = state.jobs.resolve(KNOWN).unwrap();
        let detail = state
            .jobs
            .detail(&state, job)
            .expect("a known job has a detail view");

        assert_eq!(detail.info.key, KNOWN);
        assert!(detail.runs.is_empty());
        assert!(detail.info.last_run.is_none());
    }

    #[tokio::test]
    async fn a_module_job_is_listed_after_the_builtins_with_its_own_schedule() {
        use crate::model::Category;
        use crate::services::jobs::RemoteRun;

        let state = test_state();
        let run: RemoteRun = std::sync::Arc::new(|_ctx| Ok(()));
        state.jobs.register_remote(
            "mod.listed",
            Category::Maintenance,
            Some("0 4 * * *".into()),
            run,
        );

        let infos = state.jobs.list(&state);
        let listed = infos.last().expect("at least one job");
        assert_eq!(
            listed.key, "mod.listed",
            "module jobs come after the built-ins"
        );
        assert_eq!(listed.default_schedule.as_deref(), Some("0 4 * * *"));
        assert!(listed.next_run_at.is_some());
    }

    #[tokio::test]
    async fn a_running_job_reports_the_progress_it_last_published() {
        use crate::model::Category;
        use crate::services::jobs::test_support::publishing_progress;
        use crate::services::jobs::JobKey;

        let state = test_state();
        state.jobs.register_remote(
            "mod.progressing",
            Category::Maintenance,
            None,
            publishing_progress(3, 10),
        );
        let run_id = state
            .jobs
            .trigger(state.clone(), JobKey("mod.progressing"), "manual")
            .expect("triggered");

        let mut info = None;
        for _ in 0..300 {
            let found = state
                .jobs
                .list(&state)
                .into_iter()
                .find(|i| i.key == "mod.progressing")
                .expect("registered");
            if found.progress_done == Some(3) {
                info = Some(found);
                break;
            }
            tokio::time::sleep(std::time::Duration::from_millis(10)).await;
        }
        let info = info.expect("the run published its progress");
        assert!(info.running);
        assert_eq!(info.run_id.as_deref(), Some(run_id.as_str()));
        assert_eq!(info.progress_total, Some(10));

        state.jobs.cancel(JobKey("mod.progressing"));
    }

    #[test]
    fn resolves_no_key_for_a_job_that_does_not_exist() {
        let state = test_state();
        assert!(state.jobs.resolve("nope.not.a.job").is_none());
    }
}
