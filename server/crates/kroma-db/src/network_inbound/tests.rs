use super::*;

const NOW_MS: i64 = 1_800_000_000_000;

fn tally(day: i64, address: &str, count: i64, last_at: i64) -> InboundTally {
    InboundTally {
        day,
        address: address.into(),
        via: "lan".into(),
        user_agent: "Mozilla/5.0".into(),
        count,
        bytes_in: count * 10,
        bytes_out: count * 100,
        last_at,
    }
}

#[test]
fn a_delta_folds_into_its_days_row() {
    let pool = crate::testing::temp_pool("inbound-fold");
    let today = day_of(NOW_MS);

    add(&pool, &[tally(today, "192.168.1.2", 2, NOW_MS)]).unwrap();
    add(&pool, &[tally(today, "192.168.1.2", 3, NOW_MS + 1)]).unwrap();

    let rows = since(&pool, today, 10).unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(
        (rows[0].address.as_str(), rows[0].via.as_str()),
        ("192.168.1.2", "lan")
    );
    assert_eq!(rows[0].count, 5);
    assert_eq!(rows[0].bytes_out, 500);
    assert_eq!(rows[0].last_at, NOW_MS + 1);
}

#[test]
fn the_client_seen_last_comes_first() {
    let pool = crate::testing::temp_pool("inbound-order");
    let today = day_of(NOW_MS);
    add(
        &pool,
        &[
            tally(today, "192.168.1.2", 500, NOW_MS),
            tally(today, "192.168.1.3", 1, NOW_MS + 9),
        ],
    )
    .unwrap();

    let rows = since(&pool, today, 1).unwrap();

    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].address, "192.168.1.3");
}

#[test]
fn totals_count_each_address_once_across_days() {
    let pool = crate::testing::temp_pool("inbound-totals");
    let today = day_of(NOW_MS);
    add(
        &pool,
        &[
            tally(today - 1, "192.168.1.2", 1, NOW_MS),
            tally(today, "192.168.1.2", 1, NOW_MS),
            tally(today, "192.168.1.3", 1, NOW_MS),
        ],
    )
    .unwrap();

    let totals = totals_since(&pool, today - 1).unwrap();

    assert_eq!(totals.requests, 3);
    assert_eq!(totals.addresses, 2);
}

#[test]
fn prune_drops_only_the_days_past_retention() {
    let pool = crate::testing::temp_pool("inbound-prune");
    let today = day_of(NOW_MS);
    add(
        &pool,
        &[
            tally(today - RETENTION_DAYS - 1, "192.168.1.2", 1, NOW_MS),
            tally(today, "192.168.1.2", 1, NOW_MS),
        ],
    )
    .unwrap();

    let removed = prune(&pool, NOW_MS).unwrap();

    assert_eq!(removed, 1);
    assert_eq!(totals_since(&pool, 0).unwrap().requests, 1);
}

fn agent(day: i64, address: &str, user_agent: String) -> InboundTally {
    InboundTally {
        user_agent,
        ..tally(day, address, 1, NOW_MS)
    }
}

#[test]
fn one_address_keeps_a_bounded_number_of_user_agents() {
    let pool = crate::testing::temp_pool("inbound-agents");
    let today = day_of(NOW_MS);
    let first: Vec<_> = (0..60)
        .map(|n| agent(today, "203.0.113.7", format!("probe-{n}")))
        .collect();
    let second: Vec<_> = (60..100)
        .map(|n| agent(today, "203.0.113.7", format!("probe-{n}")))
        .collect();

    add(&pool, &first).unwrap();
    add(&pool, &second).unwrap();

    let rows = since(&pool, today, 1_000).unwrap();
    assert_eq!(rows.len(), 33);
    assert_eq!(rows.iter().map(|row| row.count).sum::<i64>(), 100);
    assert_eq!(
        rows.iter().filter(|row| row.user_agent.is_empty()).count(),
        1
    );
}

#[test]
fn a_user_agent_already_kept_still_takes_its_counts() {
    let pool = crate::testing::temp_pool("inbound-kept-agent");
    let today = day_of(NOW_MS);
    let many: Vec<_> = (0..40)
        .map(|n| agent(today, "203.0.113.7", format!("probe-{n}")))
        .collect();
    add(&pool, &many).unwrap();

    add(&pool, &[agent(today, "203.0.113.7", "probe-3".into())]).unwrap();

    let rows = since(&pool, today, 1_000).unwrap();
    let probe = rows.iter().find(|row| row.user_agent == "probe-3").unwrap();
    assert_eq!(probe.count, 2);
}

#[test]
fn the_last_row_of_a_day_goes_to_a_new_address_and_the_next_ones_share_one() {
    let pool = crate::testing::temp_pool("inbound-full-day");
    let today = day_of(NOW_MS);
    pool.execute(
        "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 19999) \
             INSERT INTO network_inbound_daily \
             SELECT ?1, 'a' || i, 'lan', '', 1, 0, 0, 0 FROM n",
        params![today],
    )
    .unwrap();

    add(
        &pool,
        &[
            tally(today, "198.51.100.1", 1, NOW_MS),
            tally(today, "198.51.100.2", 1, NOW_MS),
            tally(today, "198.51.100.3", 1, NOW_MS),
        ],
    )
    .unwrap();

    let totals = totals_since(&pool, today).unwrap();
    assert_eq!(totals.requests, 20_002);
    assert_eq!(totals.addresses, 20_001);
}

#[test]
fn a_flush_waits_for_another_write_to_commit_instead_of_failing() {
    let pool = crate::testing::temp_pool("inbound-busy");
    let today = day_of(NOW_MS);
    add(&pool, &[tally(today, "192.168.1.2", 1, NOW_MS)]).unwrap();
    let writer = pool.get().unwrap();
    writer.execute_batch("BEGIN IMMEDIATE").unwrap();

    let holder = std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(200));
        writer.execute_batch("COMMIT").unwrap();
    });
    let written = add(&pool, &[tally(today, "192.168.1.2", 2, NOW_MS + 1)]);
    holder.join().unwrap();

    assert!(written.is_ok(), "{written:?}");
    assert_eq!(since(&pool, today, 10).unwrap()[0].count, 3);
}
