//! Process-wide application state. The library lives in SQLite; this just holds
//! the connection pool, resolved config, and whether ffprobe answers.

use std::sync::Arc;

use crate::config::Config;
use crate::db::Pool;
use crate::infra::events::Bus;
use crate::infra::external_subtitles::ExternalSubtitles;
use crate::infra::metadata;
use crate::infra::metrics::Metrics;
use crate::infra::or_warn::OrWarn as _;
use crate::infra::previews::Previews;
use crate::infra::storyboard::Storyboard;
use crate::services::account_cache::AccountCache;
use crate::services::activity;
use crate::services::jobs::JobManager;
use crate::services::listings::Listings;
use crate::services::live_clips::LiveClips;
use crate::services::pairing::{handoff, quickconnect, Handoff, QuickConnect};
use crate::services::playback::{Registry, Viewings};
use crate::services::progress::ProgressWriter;
use crate::services::search::SearchEngine;
use crate::services::sections::{HomeMemo, VectorCache};
use crate::services::settings::Settings;
use crate::services::subtitles::GenRegistry;
use crate::services::trending_lists::TrendingLists;
use crate::services::watched::Watched;
use kroma_media::hls;
use kroma_media::probe::Ffprobe;

/// Resolves a point name to every module currently contributing it. The core
/// holds only this: it never learns which module answers, or what the point is
/// for.
pub type Contributions =
    std::sync::Arc<dyn Fn(&str) -> Vec<kroma_module_host::Contribution> + Send + Sync>;

/// The ids of installed modules that came from the official catalog. A function
/// for the same reason [`Contributions`] is one: the core is handed opaque
/// strings on demand and never holds a roster of what exists.
pub type OfficialModules = std::sync::Arc<dyn Fn() -> Vec<String> + Send + Sync>;

/// Everything the composition root (the binary) contributes from module crates,
/// bundled so the core roster keeps naming no module type. See [`AppState::new`].
pub struct ModuleWiring {
    pub services: std::collections::HashMap<
        std::any::TypeId,
        std::sync::Arc<dyn std::any::Any + Send + Sync>,
    >,
    pub jobs: &'static [crate::services::jobs::Builtin],
    pub contributions: Contributions,
    pub official_modules: OfficialModules,
    pub permissions: crate::services::network::DeclaredPermissions,
    pub network_providers: crate::services::network::NetworkProviders,
    pub network_listeners: crate::services::network::DeclaredListeners,
}

pub struct AppState {
    pub config: Config,
    pub ffprobe: Ffprobe,
    pub db: Pool,
    pub account_cache: AccountCache,
    pub settings: Settings,
    pub metadata_cache: Arc<metadata::Cache>,
    pub art_refills: crate::services::art_refill::Inflight,
    pub events: Bus,
    pub activity: activity::Shared,
    pub hls: hls::HlsEngine,
    pub storyboard: Storyboard,
    pub live_clips: LiveClips,
    pub external_subtitles: ExternalSubtitles,
    pub quickconnect: QuickConnect,
    pub sso: crate::services::sso::Sso,
    pub handoff: Handoff,
    pub playback: Registry,
    pub viewings: Viewings,
    pub together: crate::services::together::Sweeper,
    pub presence: crate::services::presence::Presence,
    pub glimpses: crate::services::splash::glimpse::Glimpses,
    pub last_seen: crate::services::last_seen::LastSeen,
    pub progress: Arc<ProgressWriter>,
    pub cast: crate::services::cast::Registry,
    pub sockets: crate::services::sockets::Sockets,
    pub metrics: Metrics,
    pub embedder: crate::point::Point,
    pub network: Arc<crate::services::network::Network>,
    pub direct: crate::services::direct::Direct,
    pub relay: crate::services::relay::Relay,
    pub search: Arc<SearchEngine>,
    pub people: Watched<crate::db::Credits>,
    pub listings: Listings,
    pub vectors: Arc<VectorCache>,
    pub home: HomeMemo,
    pub trending_lists: TrendingLists,
    pub jobs: Arc<JobManager>,
    pub subtitle_gen: Arc<GenRegistry>,
    pub instance_id: String,
    pub library_counts: Arc<crate::services::library_counts::LibraryCounts>,
    pub image_cache: Arc<crate::services::image_cache::ImageCache>,
    // Signs the media tickets the byte routes accept in a URL. Never served.
    pub media_ticket_key: String,
    pub downloads: crate::services::offline::Downloads,
    me: std::sync::Weak<AppState>,
    pub(crate) contributions: Contributions,
    pub(crate) official_modules: OfficialModules,
    pub(crate) services: std::collections::HashMap<
        std::any::TypeId,
        std::sync::Arc<dyn std::any::Any + Send + Sync>,
    >,
    // The harness's scratch `data_dir`, held here rather than by the test body:
    // a test hands clones of this state to background jobs, so the last handle
    // to go is the only one that outlives everything writing into the dir.
    #[cfg(test)]
    scratch_dir: std::sync::OnceLock<kroma_testing::TempDir>,
}

pub type SharedState = Arc<AppState>;

impl AppState {
    /// Re-shares this state as an `Arc` (e.g. to trigger a job). `None` only
    /// before the self-reference is seeded in [`AppState::new`].
    pub(crate) fn shared(&self) -> Option<SharedState> {
        self.me.upgrade()
    }
}

fn recover_interrupted_work(db: &Pool) {
    let _ = crate::db::reconcile_running_runs(db);
    let _ = crate::db::drop_orphan_job_logs(db);
    let _ = crate::db::imports::fail_interrupted(db, kroma_primitives::now_ms());
    crate::services::pipeline::recover_on_boot(db);
}

impl AppState {
    pub fn new(
        config: Config,
        ffprobe: Ffprobe,
        db: Pool,
        settings: Settings,
        embedder: crate::point::Point,
        wiring: ModuleWiring,
    ) -> SharedState {
        let ModuleWiring {
            services,
            jobs: module_jobs,
            contributions,
            official_modules,
            permissions,
            network_providers,
            network_listeners,
        } = wiring;
        let (instance_id, media_ticket_key) = mint_identities(&settings, &db);
        recover_interrupted_work(&db);
        let network = Arc::new(
            network_points(&db, (&config, &settings), &contributions)
                .with_providers(network_providers)
                .with_listeners(network_listeners)
                .with_declared(permissions),
        );
        let events = Bus::new();
        Arc::new_cyclic(|weak| AppState {
            hls: start_media(&config, &settings),
            direct: crate::services::direct::Direct::new(config.public_ip_url.clone()),
            relay: crate::services::relay::Relay::default(),
            storyboard: Storyboard::new(&config.data_dir),
            live_clips: LiveClips::default(),
            image_cache: Arc::new(crate::services::image_cache::ImageCache::new(&config.data_dir)),
            downloads: crate::services::offline::Downloads::new(&config.data_dir, &settings),
            viewings: Viewings::new(events.clone()),
            together: crate::services::together::Sweeper::default(),
            presence: crate::services::presence::Presence::new(events.clone()),
            glimpses: Default::default(),
            config,
            ffprobe,
            progress: Arc::new(ProgressWriter::new(db.clone())),
            search: Arc::new(SearchEngine::watching(&db).expect("init search index")),
            people: Watched::new(&db, crate::db::Credits::TABLES),
            listings: Listings::new(&db),
            account_cache: AccountCache::new(&db),
            metrics: Metrics::new(db.clone()),
            home: HomeMemo::new(&db),
            jobs: Arc::new(job_manager(module_jobs, &db, &settings)),
            db,
            settings,
            metadata_cache: Arc::new(metadata::Cache::new()),
            art_refills: Default::default(),
            events,
            activity: activity::new(),
            external_subtitles: ExternalSubtitles::default(),
            quickconnect: quickconnect::new(),
            sso: Default::default(),
            handoff: handoff::new(),
            playback: Registry::new(),
            last_seen: Default::default(),
            cast: crate::services::cast::Registry::new(),
            sockets: Default::default(),
            embedder,
            network,
            vectors: Arc::new(VectorCache::new()),
            trending_lists: TrendingLists::default(),
            subtitle_gen: Arc::new(GenRegistry::default()),
            instance_id,
            library_counts: Default::default(),
            media_ticket_key,
            me: weak.clone(),
            contributions,
            official_modules,
            services,
            #[cfg(test)]
            scratch_dir: std::sync::OnceLock::new(),
        })
    }

    /// The preview clips this server keeps.
    pub fn previews(&self) -> Previews {
        Previews::new(&self.config.data_dir)
    }
}

fn network_points(
    db: &Pool,
    (config, settings): (&Config, &Settings),
    contributions: &Contributions,
) -> crate::services::network::Network {
    use crate::services::network::{NETWORK_POINT, Network, POLICY_POINT};
    let point = |name| crate::point::Point::new(name, contributions.clone());
    Network::new(db.clone(), settings.clone(), point(NETWORK_POINT))
        .with_middleware(point(POLICY_POINT))
        .with_core_ports(config.port, config.https.port)
}

fn job_manager(
    module_jobs: &'static [crate::services::jobs::Builtin],
    db: &Pool,
    settings: &Settings,
) -> JobManager {
    let mut jobs = JobManager::default();
    crate::services::jobs::register_all(&mut jobs);
    for b in module_jobs {
        jobs.register(b);
    }
    jobs.load_schedules(db);
    jobs.set_pipeline_paused(settings.get_bool("pipelinePaused"));
    jobs
}

fn mint_identities(settings: &Settings, db: &Pool) -> (String, String) {
    // Mint (or read back) this install's stable identity before anything can
    // serve `/api/health`.
    let instance_id = crate::services::settings::ensure_instance_id(settings, db);
    let media_ticket_key = crate::services::media_ticket::signing_key(settings, db);
    crate::services::server_key::identity(settings, db).or_warn("this server has no key of its own");
    // Minted here rather than on the statistics job's first run: the settings
    // page shows it and an operator quotes it to have their row erased, so it
    // has to exist from the moment the feature is on rather than an hour later.
    let counted = settings.get_bool(crate::services::stats::ENABLED_KEY);
    let _ = counted.then(|| crate::services::stats::ensure_identity(settings, db));
    (instance_id, media_ticket_key)
}

fn start_media(config: &Config, settings: &Settings) -> hls::HlsEngine {
    kroma_media::ffmpeg_gate::set_capacity(crate::services::settings::media_workers(settings));
    kroma_media::indexes::keep_in(config.data_dir.join("indexes"));
    crate::services::settings::apply_encoder_choice(settings);
    hls::HlsEngine::new(
        config.data_dir.join("hls"),
        crate::services::settings::max_transcodes(settings),
        crate::services::settings::transcode_cache_limit_bytes(settings),
    )
}

#[cfg(test)]
impl AppState {
    pub(crate) fn own_scratch_dir(&self, dir: kroma_testing::TempDir) {
        assert!(
            self.scratch_dir.set(dir).is_ok(),
            "the scratch dir is handed over once"
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Category;
    use crate::services::jobs::{Builtin, JobContext, JobKey};

    static CONTRIBUTED_RUNS: std::sync::atomic::AtomicUsize =
        std::sync::atomic::AtomicUsize::new(0);

    fn count_a_run(_ctx: &JobContext) -> anyhow::Result<()> {
        CONTRIBUTED_RUNS.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        Ok(())
    }

    static MODULE_JOB: &[Builtin] = &[Builtin {
        key: JobKey("test.module.contributed"),
        category: Category::Maintenance,
        schedule: Some("0 3 * * *"),
        triggers: &[],
        run: count_a_run,
    }];

    #[test]
    fn a_modules_own_jobs_join_the_roster_beside_the_built_ins() {
        let dir = kroma_testing::temp_dir("state-module-jobs");
        let db = crate::db::testing::empty_at(&dir.path().join("kroma.db"));
        let settings = Settings::load(&db);
        let config = Config {
            host: "127.0.0.1".into(),
            port: 0,
            data_dir: dir.path().to_path_buf(),
            tmdb_language: "en-US".into(),
            ..Default::default()
        };
        let state = AppState::new(
            config,
            Ffprobe::absent(),
            db,
            settings,
            crate::point::Point::absent("embedder"),
            ModuleWiring {
                services: std::collections::HashMap::new(),
                jobs: MODULE_JOB,
                contributions: Arc::new(|_| Vec::new()),
                official_modules: Arc::new(Vec::new),
                permissions: Arc::new(|_| None),
                network_providers: Arc::new(Vec::new),
                network_listeners: Arc::new(Vec::new),
            },
        );
        state.own_scratch_dir(dir);

        let keys: Vec<String> = state.jobs.list(&state).into_iter().map(|j| j.key).collect();
        assert!(
            keys.iter().any(|k| k == "test.module.contributed"),
            "the module job should be registered: {keys:?}"
        );
        assert!(keys.len() > 1, "the built-ins are still there");

        assert!(
            state.jobs.resolve("test.module.contributed").is_some(),
            "and it is triggerable"
        );
        (MODULE_JOB[0].run)(&JobContext::for_test(state.clone())).unwrap();
        assert_eq!(
            CONTRIBUTED_RUNS.load(std::sync::atomic::Ordering::Relaxed),
            1
        );
    }
}
