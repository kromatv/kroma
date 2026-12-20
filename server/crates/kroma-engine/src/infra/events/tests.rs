use super::*;

fn item(id: &str) -> ServerEvent {
    ServerEvent::ItemUpdated { id: id.to_string() }
}

fn job_log() -> ServerEvent {
    ServerEvent::JobLog {
        run_id: "r1".into(),
        level: "info",
        message: "loudness /media/film.mkv".into(),
    }
}

struct Socket {
    id: &'static str,
    connection: u64,
    admin: bool,
    shown: &'static [&'static str],
}

impl Reader for Socket {
    fn id(&self) -> &str {
        self.id
    }

    fn connection(&self) -> u64 {
        self.connection
    }

    fn is_admin(&self) -> bool {
        self.admin
    }

    async fn sees(&self, title: &NamedTitle) -> bool {
        self.shown.contains(&title.id.as_str())
    }
}

const ADMIN: Socket = Socket {
    id: "admin",
    connection: 1,
    admin: true,
    shown: &["m1"],
};

const MEMBER: Socket = Socket {
    id: "member",
    connection: 2,
    admin: false,
    shown: &["m1"],
};

#[tokio::test]
async fn a_job_log_line_reaches_only_a_reader_who_runs_the_server() {
    let bus = Bus::new();
    let mut rx = bus.subscribe();

    bus.publish(job_log());

    let env = rx.try_recv().expect("published");
    assert!(env.payload_for_reader(&ADMIN).await.is_some());
    assert!(env.payload_for_reader(&MEMBER).await.is_none());
    assert!(env.payload_for("member").is_none());
}

#[tokio::test]
async fn a_title_update_reaches_only_a_reader_who_sees_the_title() {
    let bus = Bus::new();
    let mut rx = bus.subscribe();

    bus.publish(item("m1"));
    bus.publish(item("m2"));

    let shown = rx.try_recv().expect("first");
    let hidden = rx.try_recv().expect("second");
    assert!(shown.payload_for_reader(&MEMBER).await.is_some());
    assert!(hidden.payload_for_reader(&MEMBER).await.is_none());
    assert!(hidden.payload_for_modules().is_some());
}

#[tokio::test]
async fn what_a_title_is_held_to_is_read_once_for_every_reader() {
    let title = NamedTitle::new(TitleKind::Item, "m1");
    let reads = AtomicU64::new(0);
    let read = || async {
        reads.fetch_add(1, Ordering::Relaxed);
        Ok::<_, ()>(Some(crate::db::TitleAccess::default()))
    };

    title.access(read).await;
    title.access(read).await;

    assert_eq!(reads.load(Ordering::Relaxed), 1);
}

#[tokio::test]
async fn a_failed_read_is_tried_again_by_the_next_reader() {
    let title = NamedTitle::new(TitleKind::Item, "m1");
    let failed = || async { Err::<Option<crate::db::TitleAccess>, ()>(()) };
    let found = || async { Ok::<_, ()>(Some(crate::db::TitleAccess::default())) };

    title.access(failed).await;
    let access = title.access(found).await;

    assert!(access.is_some());
}

#[test]
fn broadcast_events_reach_every_subscriber() {
    let bus = Bus::new();
    let mut a = bus.subscribe();
    let mut b = bus.subscribe();
    bus.publish(ServerEvent::LibraryUpdated);
    for rx in [&mut a, &mut b] {
        let env = rx.try_recv().expect("published to all subscribers");
        assert!(env.visible_to("alice"));
        assert!(env.visible_to("bob"));
    }
}

#[test]
fn addressed_events_are_visible_only_to_their_user() {
    let bus = Bus::new();
    let mut rx = bus.subscribe();
    bus.publish_to("alice", item("x"));
    let env = rx.try_recv().expect("published");
    // Every socket still RECEIVES it (one broadcast channel), but only
    // alice's pump is allowed to forward it.
    assert!(env.visible_to("alice"));
    assert!(!env.visible_to("bob"));
    assert_eq!(env.audience, Audience::User("alice".into()));
}

#[test]
fn the_payload_is_reachable_for_its_viewer_only() {
    let bus = Bus::new();
    let mut rx = bus.subscribe();
    bus.publish(item("abc"));
    let env = rx.try_recv().expect("published");
    assert!(
        env.payload_unrouted().contains("item.updated"),
        "{}",
        env.payload_unrouted()
    );
    assert!(env.payload_unrouted().contains("abc"));
}

#[test]
fn a_catalogue_change_is_counted_with_nobody_listening() {
    let bus = Bus::new();
    let before = bus.catalog_version();

    bus.publish(ServerEvent::LibraryUpdated);

    assert_eq!(bus.catalog_version(), before + 1);
}

#[test]
fn a_catalogue_change_is_timed_when_it_is_published() {
    let bus = Bus::new();
    let before = kroma_primitives::now_ms();

    bus.publish(ServerEvent::LibraryUpdated);

    assert!(bus.catalog_changed_at_ms() >= before);
}

#[test]
fn playback_activity_leaves_the_last_catalogue_change_where_it_was() {
    let bus = Bus::new();

    bus.publish(ServerEvent::PlaybackUpdated { count: 1 });

    assert_eq!(bus.catalog_changed_at_ms(), i64::MIN);
}

#[test]
fn playback_activity_is_not_a_catalogue_change() {
    let bus = Bus::new();
    let before = bus.catalog_version();

    bus.publish(ServerEvent::PlaybackUpdated { count: 1 });
    bus.publish(ServerEvent::EnrichProgress { done: 1, total: 2 });

    assert_eq!(bus.catalog_version(), before);
}

#[test]
fn a_clone_of_the_bus_counts_into_the_same_version() {
    let bus = Bus::new();
    let handle = bus.clone();

    handle.publish(item("x"));

    assert_eq!(bus.catalog_version(), 1);
}

#[test]
fn what_only_modules_hear_reaches_no_client() {
    let bus = Bus::new();
    let mut rx = bus.subscribe();

    bus.publish_to_modules(&serde_json::json!({ "type": "viewing.started" }));

    let env = rx.try_recv().expect("published");
    assert!(!env.visible_to("alice"));
    assert!(env.payload_for("alice").is_none());
    assert_eq!(
        env.payload_for_modules(),
        Some(r#"{"type":"viewing.started"}"#)
    );
}

#[tokio::test]
async fn an_event_for_one_socket_reaches_that_socket_and_no_module() {
    let bus = Bus::new();
    let mut rx = bus.subscribe();

    bus.publish_to_socket(2, item("x"));

    let env = rx.try_recv().expect("published");
    assert!(env.payload_for_reader(&MEMBER).await.is_some());
    assert!(env.payload_for_reader(&ADMIN).await.is_none());
    assert!(env.payload_for("member").is_none());
    assert!(env.payload_for_modules().is_none());
}

#[test]
fn modules_hear_broadcasts_but_not_what_is_addressed_to_one_person() {
    let bus = Bus::new();
    let mut rx = bus.subscribe();

    bus.publish(item("x"));
    bus.publish_to("alice", item("y"));

    let broadcast = rx.try_recv().expect("broadcast");
    let addressed = rx.try_recv().expect("addressed");
    assert!(broadcast.payload_for_modules().is_some());
    assert!(addressed.payload_for_modules().is_none());
}

#[test]
fn publishing_without_subscribers_is_a_noop() {
    let bus = Bus::new();
    bus.publish(item("x"));
    bus.publish_to("alice", item("x"));
    // Subscribing afterwards sees nothing: nothing was ever serialized.
    let mut rx = bus.subscribe();
    assert!(rx.try_recv().is_err());
}
