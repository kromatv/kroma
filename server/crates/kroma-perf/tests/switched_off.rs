use std::time::Duration;

use kroma_perf::{install, job, profiler, record, span_layer, Measured, Window};
use tracing_subscriber::layer::SubscriberExt;

#[test]
fn a_process_that_measures_nothing_still_does_its_work() {
    install();
    profiler().set_enabled(false);
    let subscriber = tracing_subscriber::registry().with(span_layer(&["switched_off"]));
    let connection = rusqlite::Connection::open_in_memory().unwrap();
    let read = || connection.query_row("SELECT 7", [], |row| row.get::<_, i64>(0));

    let answer = tracing::subscriber::with_default(subscriber, || {
        job("test.off", || {
            tracing::trace_span!("unmeasured").in_scope(read)
        })
    });
    record(Measured {
        kind: "fs",
        label: "stat",
        origin: None,
        elapsed: Duration::from_millis(1),
    });

    assert_eq!(answer, Ok(7));
    assert!(profiler().window(Window::Hour).is_empty());
}
