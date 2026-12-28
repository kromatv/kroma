PRAGMA user_version = 66;
CREATE TABLE libraries (
        id        TEXT PRIMARY KEY,
        name      TEXT NOT NULL,
        kind      TEXT NOT NULL,
        path      TEXT NOT NULL,
        added_at  TEXT NOT NULL
    );
CREATE TABLE shows (
        id        TEXT PRIMARY KEY,
        library   TEXT NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
        title     TEXT NOT NULL,
        year      INTEGER,
        metadata  TEXT,
        added_at  TEXT NOT NULL
    );
CREATE TABLE items (
        id            TEXT PRIMARY KEY,
        kind          TEXT NOT NULL,
        title         TEXT NOT NULL,
        year          INTEGER,
        duration_ms   INTEGER,
        container     TEXT NOT NULL,
        v_bit_depth   INTEGER,
        a_codec       TEXT,
        a_channels    INTEGER,
        a_language    TEXT,
        subtitles     TEXT NOT NULL DEFAULT '[]',
        library       TEXT NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
        show_id       TEXT REFERENCES shows(id) ON DELETE CASCADE,
        show_title    TEXT,
        season        INTEGER,
        episode       INTEGER,
        episode_end   INTEGER,
        episode_title TEXT,
        rel_path      TEXT,
        abs_path      TEXT,
        metadata      TEXT,
        added_at      TEXT NOT NULL
    , absent_since INTEGER);
CREATE TABLE files (
        id          TEXT PRIMARY KEY,
        item_id     TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        abs_path    TEXT NOT NULL UNIQUE,
        rel_path    TEXT,
        container   TEXT NOT NULL DEFAULT '',
        size        INTEGER,
        mtime       INTEGER,
        edition     TEXT,
        duration_ms INTEGER,
        v_codec     TEXT,
        v_width     INTEGER,
        v_height    INTEGER,
        v_hdr       INTEGER,
        v_bit_depth INTEGER,
        a_codec     TEXT,
        a_channels  INTEGER,
        a_language  TEXT,
        audio_tracks TEXT NOT NULL DEFAULT '[]',
        subtitles   TEXT NOT NULL DEFAULT '[]',
        probed      INTEGER NOT NULL DEFAULT 0,
        unreadable  TEXT,
        v_hdr_format TEXT,
        v_dv_profile INTEGER,
        v_color_primaries TEXT,
        v_color_transfer  TEXT,
        v_color_matrix    TEXT
    , external_subtitle_languages TEXT NOT NULL DEFAULT '[]');
CREATE INDEX idx_items_library ON items(library);
CREATE INDEX idx_items_kind    ON items(kind);
CREATE INDEX idx_items_show    ON items(show_id, season, episode);
CREATE INDEX idx_items_added   ON items(added_at DESC);
CREATE INDEX idx_shows_library ON shows(library);
CREATE INDEX idx_files_item    ON files(item_id);
CREATE INDEX idx_files_abs     ON files(abs_path);
CREATE INDEX idx_files_probed  ON files(probed);
CREATE TABLE markers (
        item_id    TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        kind       TEXT NOT NULL,
        start_ms   INTEGER NOT NULL,
        end_ms     INTEGER NOT NULL,
        source     TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (item_id, kind)
    );
CREATE TABLE audio_analysis (
        file_id     TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
        track_index INTEGER NOT NULL,
        lufs_i      REAL NOT NULL,
        lra         REAL NOT NULL,
        true_peak   REAL NOT NULL,
        dialog_lufs REAL,
        verdict     TEXT NOT NULL,
        updated_at  TEXT NOT NULL,
        PRIMARY KEY (file_id, track_index)
    );
CREATE TABLE downloaded_subtitles (
        id         TEXT PRIMARY KEY,
        item_id    TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        language   TEXT,
        label      TEXT NOT NULL,
        provider   TEXT NOT NULL,
        path       TEXT NOT NULL,
        created_at TEXT NOT NULL
    );
CREATE INDEX idx_dl_subs_item ON downloaded_subtitles(item_id);
CREATE TABLE sessions (
        token      TEXT PRIMARY KEY,
        user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at INTEGER NOT NULL
    , access_token TEXT);
CREATE TABLE access_tokens (
        token        TEXT PRIMARY KEY,
        user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at   TEXT NOT NULL,
        expires_at   INTEGER NOT NULL,
        pin_verified INTEGER NOT NULL DEFAULT 0,
        last_seen    TEXT
    , user_agent TEXT, language TEXT, app TEXT, address TEXT, via TEXT);
CREATE TABLE progress (
        user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_id     TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        position_ms INTEGER NOT NULL,
        duration_ms INTEGER,
        updated_at  TEXT NOT NULL,
        PRIMARY KEY (user_id, item_id)
    );
CREATE TABLE invites (
        token       TEXT PRIMARY KEY,
        permissions TEXT NOT NULL DEFAULT '["playback"]',
        created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at  TEXT NOT NULL,
        expires_at  INTEGER NOT NULL,
        used_at     TEXT
    , user_id TEXT REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE credential_resets (
        token       TEXT PRIMARY KEY,
        user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash   TEXT NOT NULL,
        attempts    INTEGER NOT NULL DEFAULT 0,
        created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at  TEXT NOT NULL,
        expires_at  INTEGER NOT NULL,
        used_at     TEXT
    );
CREATE TABLE email_verifications (
        token       TEXT PRIMARY KEY,
        user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        email       TEXT NOT NULL,
        created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at  TEXT NOT NULL,
        expires_at  INTEGER NOT NULL,
        used_at     TEXT
    );
CREATE TABLE reset_requests (
        user_id     TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        created_at  TEXT NOT NULL
    );
CREATE TABLE watched (
        user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_id    TEXT NOT NULL,
        watched_at TEXT NOT NULL,
        PRIMARY KEY (user_id, item_id)
    );
CREATE TABLE season_meta (
        show_id TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
        season  INTEGER NOT NULL,
        casts   TEXT NOT NULL,
        PRIMARY KEY (show_id, season)
    );
CREATE TABLE library_gaps (
        show_id     TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
        tmdb_id     INTEGER NOT NULL,
        title       TEXT NOT NULL,
        poster_url  TEXT,
        season      INTEGER NOT NULL,
        episode     INTEGER NOT NULL,
        air_date    TEXT,
        detected_at INTEGER NOT NULL,
        PRIMARY KEY (show_id, season, episode)
    );
CREATE TABLE episode_guide (
        show_id   TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
        season    INTEGER NOT NULL,
        episode   INTEGER NOT NULL,
        title     TEXT,
        overview  TEXT,
        air_date  TEXT,
        still_url TEXT,
        PRIMARY KEY (show_id, season, episode)
    );
CREATE TABLE my_list (
        user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_id  TEXT NOT NULL,
        added_at TEXT NOT NULL,
        PRIMARY KEY (user_id, item_id)
    );
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_progress_user ON progress(user_id, updated_at DESC);
CREATE INDEX idx_watched_user  ON watched(user_id);
CREATE INDEX idx_my_list_user  ON my_list(user_id, added_at DESC);
CREATE TABLE settings (
        key        TEXT PRIMARY KEY,
        value      TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
CREATE TABLE play_history (
        id         TEXT PRIMARY KEY,
        user_id    TEXT,
        username   TEXT,
        item_id    TEXT,
        kind       TEXT NOT NULL,
        title      TEXT NOT NULL,
        library    TEXT,
        started_at INTEGER NOT NULL,
        ended_at   INTEGER NOT NULL,
        watched_ms INTEGER NOT NULL DEFAULT 0,
        device      TEXT,
        player      TEXT,
        mode        TEXT,
        network     TEXT,
        video_label TEXT,
        audio_label TEXT,
        show_title  TEXT,
        season      INTEGER,
        episode     INTEGER
    , import_server_id TEXT);
CREATE INDEX idx_history_user  ON play_history(user_id, ended_at DESC);
CREATE INDEX idx_history_ended ON play_history(ended_at DESC);
CREATE TABLE item_vectors (
        id         TEXT PRIMARY KEY,
        dim        INTEGER NOT NULL,
        vec        BLOB NOT NULL,
        updated_at TEXT NOT NULL
    );
CREATE TABLE job_schedules (
        key        TEXT PRIMARY KEY,
        schedule   TEXT,
        enabled    INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL
    );
CREATE TABLE job_runs (
        id             TEXT PRIMARY KEY,
        job_key        TEXT NOT NULL,
        trigger_kind   TEXT NOT NULL,
        status         TEXT NOT NULL,
        started_at     INTEGER NOT NULL,
        finished_at    INTEGER,
        progress_done  INTEGER,
        progress_total INTEGER,
        error          TEXT
    );
CREATE INDEX idx_job_runs_key ON job_runs(job_key, started_at DESC);
CREATE TABLE job_logs (
        run_id  TEXT NOT NULL,
        ts      INTEGER NOT NULL,
        level   TEXT NOT NULL,
        message TEXT NOT NULL
    );
CREATE INDEX idx_job_logs_run ON job_logs(run_id, ts);
CREATE TABLE user_taste (
        user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        profile    TEXT,
        sections   TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL
    );
CREATE TABLE curated_sections (
        key        TEXT PRIMARY KEY,
        rank       INTEGER NOT NULL DEFAULT 0,
        source     TEXT NOT NULL DEFAULT 'llm',
        item_ids   TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL
    );
CREATE TABLE item_suggestions (
        item_id    TEXT PRIMARY KEY,
        item_ids   TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL
    , asked_langs TEXT);
CREATE TABLE file_segments (
        file_id     TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
        mtime       INTEGER,
        size        INTEGER,
        version     INTEGER NOT NULL,
        duration_us INTEGER NOT NULL,
        v_codec     TEXT,
        segments    TEXT NOT NULL,
        updated_at  INTEGER NOT NULL
    );
CREATE TABLE pipeline_tasks (
        stage        TEXT NOT NULL,
        subject_kind TEXT NOT NULL,
        subject_id   TEXT NOT NULL,
        status       TEXT NOT NULL,
        input_sig    TEXT,
        attempts     INTEGER NOT NULL DEFAULT 0,
        priority     INTEGER NOT NULL DEFAULT 0,
        error        TEXT,
        enqueued_at  INTEGER NOT NULL,
        updated_at   INTEGER NOT NULL,
        started_at   INTEGER,
        finished_at  INTEGER,
        duration_ms  INTEGER,
        -- Earliest epoch-ms a `failed` task may be auto-retried (exponential
        -- backoff, set by `finish_batch`). NULL = no gate. Manual retry /
        -- reprocess / enqueue always clear it.
        next_retry_at INTEGER,
        PRIMARY KEY (stage, subject_kind, subject_id)
    );
CREATE INDEX idx_pipeline_ready
        ON pipeline_tasks(stage, status, priority DESC, enqueued_at);
CREATE INDEX idx_pipeline_subject
        ON pipeline_tasks(stage, subject_id);
CREATE TABLE requests (
        id           TEXT PRIMARY KEY,
        kind         TEXT NOT NULL,
        tmdb_id      INTEGER NOT NULL,
        title        TEXT NOT NULL,
        year         INTEGER,
        poster_url   TEXT,
        seasons      TEXT,
        status       TEXT NOT NULL DEFAULT 'pending',
        requested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        reviewed_by  TEXT,
        note         TEXT,
        episodes     TEXT,
        -- Airing signals synced from TMDB by the acquisition.refresh job.
        -- NULL until the first refresh.
        air_status     TEXT,
        next_air_date  TEXT,
        last_refresh_at INTEGER,
        created_at   INTEGER NOT NULL,
        updated_at   INTEGER NOT NULL
    );
CREATE INDEX idx_requests_status ON requests(status, created_at DESC);
CREATE INDEX idx_requests_ident  ON requests(kind, tmdb_id);
CREATE INDEX idx_requests_user   ON requests(requested_by, created_at DESC);
CREATE TABLE monitored (
        kind                TEXT NOT NULL,
        tmdb_id             INTEGER NOT NULL,
        title               TEXT NOT NULL,
        year                INTEGER,
        poster_url          TEXT,
        seasons             TEXT NOT NULL DEFAULT '[]',
        monitor_new_seasons INTEGER NOT NULL DEFAULT 0,
        min_availability    TEXT NOT NULL DEFAULT 'released',
        last_season         INTEGER,
        known_episodes      TEXT NOT NULL DEFAULT '{}',
        original_language   TEXT,
        aliases             TEXT NOT NULL DEFAULT '[]',
        air_status          TEXT,
        refreshed_at        INTEGER,
        added_by            TEXT REFERENCES users(id) ON DELETE SET NULL,
        added_at            INTEGER NOT NULL,
        updated_at          INTEGER NOT NULL,
        PRIMARY KEY (kind, tmdb_id)
    );
CREATE TABLE wanted (
        id             TEXT PRIMARY KEY,
        request_id     TEXT REFERENCES requests(id) ON DELETE SET NULL,
        kind           TEXT NOT NULL,
        tmdb_id        INTEGER NOT NULL,
        imdb_id        TEXT,
        title          TEXT NOT NULL,
        year           INTEGER,
        season         INTEGER,
        episode        INTEGER,
        air_date       TEXT,
        status         TEXT NOT NULL DEFAULT 'wanted',
        last_search_at INTEGER,
        search_attempts INTEGER NOT NULL DEFAULT 0,
        next_search_at INTEGER,
        vanished_at    INTEGER,
        updated_at     INTEGER NOT NULL
    );
CREATE INDEX idx_wanted_request ON wanted(request_id);
CREATE INDEX idx_wanted_ident   ON wanted(tmdb_id, season, episode);
CREATE TABLE reports (
        id            TEXT PRIMARY KEY,
        subject_kind  TEXT NOT NULL,
        subject_id    TEXT NOT NULL,
        subject_title TEXT NOT NULL,
        category      TEXT NOT NULL,
        message       TEXT,
        status        TEXT NOT NULL DEFAULT 'open',
        reported_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
        resolved_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
        resolved_at   INTEGER,
        created_at    INTEGER NOT NULL,
        updated_at    INTEGER NOT NULL
    );
CREATE INDEX idx_reports_status  ON reports(status, created_at DESC);
CREATE INDEX idx_reports_subject ON reports(subject_kind, subject_id);
CREATE INDEX idx_reports_user    ON reports(reported_by, created_at DESC);
CREATE TABLE notifications (
        id            TEXT PRIMARY KEY,
        user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category      TEXT NOT NULL,
        event         TEXT NOT NULL,
        title_key     TEXT NOT NULL,
        body_key      TEXT NOT NULL,
        params        TEXT NOT NULL DEFAULT '{}',
        link          TEXT,
        image_url     TEXT,
        actions       TEXT NOT NULL DEFAULT '[]',
        push_category TEXT,
        read_at       INTEGER,
        created_at    INTEGER NOT NULL
    , subject_kind TEXT, subject_id TEXT, actor_id TEXT, data TEXT, dedupe_key TEXT, group_key TEXT, count INTEGER NOT NULL DEFAULT 1, updated_at INTEGER, pushed_at INTEGER, resolved_at INTEGER, resolved_by TEXT, module_type TEXT, seen_at INTEGER, interacted_at INTEGER, archived_at INTEGER, expires_at INTEGER, interruption TEXT);
CREATE INDEX idx_notifications_user ON notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_unread
        ON notifications(user_id) WHERE read_at IS NULL;
CREATE TABLE notification_prefs (
        user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category TEXT NOT NULL,
        in_app   INTEGER NOT NULL DEFAULT 1,
        push     INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY (user_id, category)
    );
CREATE TABLE push_subscriptions (
        id         TEXT PRIMARY KEY,
        user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        transport  TEXT NOT NULL,
        endpoint   TEXT NOT NULL,
        p256dh     TEXT,
        auth       TEXT,
        device     TEXT,
        locale     TEXT,
        failures   INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        last_ok_at INTEGER, seal_key TEXT,
        UNIQUE (transport, endpoint)
    );
CREATE INDEX idx_push_subs_user ON push_subscriptions(user_id);
CREATE TABLE acq_file_tmdb (
        abs_path  TEXT PRIMARY KEY,
        tmdb_id   INTEGER NOT NULL
    );
CREATE TABLE tmdb_pin (
        subject_kind TEXT NOT NULL,          -- 'item' | 'show'
        subject_id   TEXT NOT NULL,
        tmdb_id      INTEGER NOT NULL,
        updated_at   INTEGER NOT NULL,
        PRIMARY KEY (subject_kind, subject_id)
    );
CREATE TABLE metadata_core (
        subject_kind TEXT NOT NULL,          -- 'item' | 'show'
        subject_id   TEXT NOT NULL,
        tmdb_id      INTEGER,
        imdb_id      TEXT,
        tvdb_id      INTEGER,
        release_date TEXT,
        rating       REAL,
        -- The provider's own spelling of the age rating, e.g. 'PG-13' | 'TV-MA' | '12'.
        certification TEXT,
        poster_url   TEXT,
        backdrop_url TEXT,
        logo_url     TEXT,
        cast_json    TEXT NOT NULL DEFAULT '[]',
        crew_json    TEXT NOT NULL DEFAULT '[]',
        -- The NAMES are localized and live in `translations`; these do not.
        tmdb_genre_ids TEXT NOT NULL DEFAULT '[]',
        updated_at   INTEGER NOT NULL,
        PRIMARY KEY (subject_kind, subject_id)
    );
CREATE INDEX idx_meta_core_tmdb ON metadata_core(tmdb_id);
CREATE TABLE translations (
        subject_kind TEXT NOT NULL,   -- 'item'|'show'|'episode'|'episode_guide'|'season_cast'|'curated'|'suggestion'
        subject_id   TEXT NOT NULL,
        lang         TEXT NOT NULL,   -- a code from i18n::SUPPORTED_LOCALES
        source       TEXT NOT NULL,   -- 'tmdb' | 'llm' | 'manual'
        data         TEXT NOT NULL,   -- JSON: {title,overview,tagline,genres,posterUrl?,logoUrl?,characters?,reason?,rev?}
        updated_at   INTEGER NOT NULL,
        PRIMARY KEY (subject_kind, subject_id, lang)
    );
CREATE INDEX idx_translations_lang ON translations(subject_kind, lang);
CREATE TABLE downloads (
        id              TEXT PRIMARY KEY,
        client_id       TEXT NOT NULL,
        client_ref      TEXT NOT NULL,
        request_id      TEXT REFERENCES requests(id) ON DELETE SET NULL,
        kind            TEXT NOT NULL,
        tmdb_id         INTEGER NOT NULL,
        title           TEXT,
        year            INTEGER,
        season          INTEGER,
        episodes        TEXT,
        release_title   TEXT NOT NULL,
        indexer_id      TEXT,
        info_hash       TEXT,
        magnet_or_url   TEXT NOT NULL,
        size_bytes      INTEGER,
        score           INTEGER,
        score_breakdown TEXT,
        status          TEXT NOT NULL DEFAULT 'queued',
        progress        REAL NOT NULL DEFAULT 0,
        save_path       TEXT,
        imported_paths  TEXT,
        error           TEXT,
        grabbed_at      INTEGER NOT NULL,
        completed_at    INTEGER,
        imported_at     INTEGER,
        details_url     TEXT,
        only_files      TEXT,
        upgrade         INTEGER NOT NULL DEFAULT 0,
        downloaded_bytes INTEGER NOT NULL DEFAULT 0,
        uploaded_bytes  INTEGER NOT NULL DEFAULT 0,
        match_source    TEXT
    , protocol TEXT NOT NULL DEFAULT 'torrent');
CREATE INDEX idx_downloads_status ON downloads(status, grabbed_at DESC);
CREATE INDEX idx_downloads_req    ON downloads(request_id);
CREATE TABLE metric_samples (
        at         INTEGER NOT NULL,
        step_secs  INTEGER NOT NULL,
        cpu_kroma  REAL NOT NULL,
        cpu_system REAL NOT NULL,
        cpu_media  REAL NOT NULL,
        ram_kroma  REAL NOT NULL,
        ram_system REAL NOT NULL,
        bw_local   REAL NOT NULL,
        bw_remote  REAL NOT NULL,
        PRIMARY KEY (step_secs, at)
    );
CREATE INDEX idx_metric_samples_at ON metric_samples(at);
CREATE TABLE whisper_jobs (
        id     TEXT PRIMARY KEY,
        stage  TEXT NOT NULL DEFAULT '',
        done   INTEGER NOT NULL DEFAULT 0,
        total  INTEGER NOT NULL DEFAULT 0,
        cancel INTEGER NOT NULL DEFAULT 0
    );
CREATE TABLE passkeys (id          TEXT PRIMARY KEY,user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,name        TEXT NOT NULL,credential  TEXT NOT NULL,created_at  TEXT NOT NULL,last_used   TEXT);
CREATE INDEX idx_passkeys_user ON passkeys(user_id);
CREATE INDEX idx_wanted_due ON wanted(status, next_search_at, air_date);
CREATE INDEX idx_downloads_grabbed ON downloads(grabbed_at DESC);
CREATE INDEX idx_downloads_client ON downloads(client_id, grabbed_at DESC);
CREATE INDEX idx_history_library ON play_history(library, ended_at DESC);
CREATE INDEX idx_history_item ON play_history(item_id);
CREATE TABLE pin_attempts (user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,fails        INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX idx_wanted_unit ON wanted(kind, tmdb_id, IFNULL(season, -1), IFNULL(episode, -1));
CREATE TABLE upgrade_tasks (
    name       TEXT PRIMARY KEY,
    done_at    INTEGER,
    attempts   INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
);
CREATE INDEX idx_notifications_subject
    ON notifications(user_id, subject_kind, subject_id)
    WHERE subject_kind IS NOT NULL;
CREATE INDEX idx_notifications_dedupe
    ON notifications(user_id, dedupe_key)
    WHERE dedupe_key IS NOT NULL;
CREATE INDEX idx_notifications_group
    ON notifications(user_id, group_key)
    WHERE group_key IS NOT NULL;
CREATE INDEX idx_notifications_resolve
    ON notifications(subject_kind, subject_id, event)
    WHERE subject_kind IS NOT NULL;
CREATE TABLE notification_deliveries (
    id              TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notification_id TEXT,
    subscription_id TEXT,
    device          TEXT,
    transport       TEXT NOT NULL,
    status          TEXT NOT NULL,
    error           TEXT,
    created_at      INTEGER NOT NULL
);
CREATE INDEX idx_notification_deliveries_user
    ON notification_deliveries(user_id, created_at DESC);
CREATE INDEX idx_notification_deliveries_at
    ON notification_deliveries(created_at);
CREATE TABLE network_flows_daily (
    day       INTEGER NOT NULL,
    caller    TEXT NOT NULL,
    purpose   TEXT NOT NULL,
    host      TEXT NOT NULL,
    route     TEXT NOT NULL,
    verdict   TEXT NOT NULL,
    count     INTEGER NOT NULL,
    bytes_in  INTEGER NOT NULL,
    bytes_out INTEGER NOT NULL,
    last_at   INTEGER NOT NULL,
    PRIMARY KEY (day, caller, purpose, host, route, verdict)
) WITHOUT ROWID;
CREATE TABLE notification_type_prefs (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type    TEXT NOT NULL,
    in_app  INTEGER,
    push    INTEGER,
    PRIMARY KEY (user_id, type)
) WITHOUT ROWID;
CREATE TABLE network_inbound_daily (
    day        INTEGER NOT NULL,
    address    TEXT NOT NULL,
    via        TEXT NOT NULL,
    user_agent TEXT NOT NULL,
    count      INTEGER NOT NULL,
    bytes_in   INTEGER NOT NULL,
    bytes_out  INTEGER NOT NULL,
    last_at    INTEGER NOT NULL,
    PRIMARY KEY (day, address, via, user_agent)
) WITHOUT ROWID;
CREATE INDEX idx_item_vectors_updated ON item_vectors(updated_at);
CREATE INDEX idx_notifications_unseen
    ON notifications(user_id) WHERE seen_at IS NULL AND archived_at IS NULL;
CREATE TABLE identities (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issuer     TEXT NOT NULL,
    subject    TEXT NOT NULL,
    label      TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_used  TEXT,
    UNIQUE (issuer, subject)
);
CREATE INDEX idx_identities_user ON identities(user_id);
CREATE TABLE join_requests (
    id         TEXT PRIMARY KEY,
    issuer     TEXT NOT NULL,
    subject    TEXT NOT NULL,
    username   TEXT NOT NULL,
    email      TEXT NOT NULL,
    name       TEXT,
    blocked    INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    UNIQUE (issuer, subject)
);
CREATE TABLE "users" (
    id                TEXT PRIMARY KEY,
    email             TEXT UNIQUE COLLATE NOCASE,
    username          TEXT NOT NULL,
    password_hash     TEXT NOT NULL,
    avatar_url        TEXT,
    permissions       TEXT NOT NULL DEFAULT '["playback"]',
    created_at        TEXT NOT NULL,
    last_seen         TEXT,
    language          TEXT,
    pin_hash          TEXT,
    audio_language    TEXT,
    subtitle_language TEXT,
    email_verified_at TEXT,
    libraries         TEXT,
    whats_new_seen    TEXT,
    waiting           INTEGER NOT NULL DEFAULT 0, maturity INTEGER, ratings_country TEXT, kids INTEGER NOT NULL DEFAULT 0,
    CHECK (email IS NOT NULL OR waiting = 1)
);
CREATE UNIQUE INDEX idx_invites_account ON invites(user_id)
    WHERE user_id IS NOT NULL AND used_at IS NULL;
CREATE UNIQUE INDEX idx_users_username ON users(username);
CREATE TABLE import_servers (
    id       TEXT PRIMARY KEY,
    importer TEXT NOT NULL,
    server   TEXT NOT NULL,
    name     TEXT NOT NULL DEFAULT '',
    UNIQUE (importer, server)
);
CREATE TABLE imports (
    id          TEXT PRIMARY KEY,
    server_id   TEXT NOT NULL REFERENCES import_servers(id) ON DELETE CASCADE,
    sign_in     TEXT,
    selection   TEXT NOT NULL,
    started_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
    status      TEXT NOT NULL,
    run_id      TEXT,
    created_at  INTEGER NOT NULL,
    started_at  INTEGER,
    finished_at INTEGER,
    report      TEXT NOT NULL DEFAULT '{}',
    failure     TEXT
);
CREATE INDEX idx_imports_created ON imports(created_at DESC);
CREATE TABLE import_records (
    server_id   TEXT NOT NULL REFERENCES import_servers(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL,
    scope       TEXT NOT NULL DEFAULT '',
    source_id   TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    target      TEXT,
    import_id   TEXT NOT NULL,
    PRIMARY KEY (server_id, kind, scope, source_id)
) WITHOUT ROWID;
CREATE TABLE import_titles (
    server_id TEXT NOT NULL REFERENCES import_servers(id) ON DELETE CASCADE,
    title_id  TEXT NOT NULL,
    described TEXT NOT NULL,
    PRIMARY KEY (server_id, title_id)
) WITHOUT ROWID;
CREATE TABLE import_unmatched (
    import_id TEXT NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
    title_id  TEXT NOT NULL,
    PRIMARY KEY (import_id, title_id)
) WITHOUT ROWID;
CREATE TABLE import_passes (
    server_id    TEXT NOT NULL REFERENCES import_servers(id) ON DELETE CASCADE,
    pass         TEXT NOT NULL,
    read_at_secs INTEGER NOT NULL,
    PRIMARY KEY (server_id, pass)
) WITHOUT ROWID;
CREATE TABLE import_folders (
    server_id TEXT NOT NULL REFERENCES import_servers(id) ON DELETE CASCADE,
    folder    TEXT NOT NULL,
    here      TEXT NOT NULL,
    PRIMARY KEY (server_id, folder)
) WITHOUT ROWID;
CREATE TABLE import_held_states (
    abs_path    TEXT NOT NULL,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    watched_at  INTEGER,
    position_ms INTEGER,
    duration_ms INTEGER,
    resumed_at  INTEGER,
    listed      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (abs_path, user_id)
) WITHOUT ROWID;
CREATE TABLE import_identities (
    abs_path      TEXT PRIMARY KEY,
    server_id     TEXT NOT NULL REFERENCES import_servers(id) ON DELETE CASCADE,
    subject       TEXT NOT NULL,
    tmdb_id       INTEGER,
    imdb_id       TEXT,
    tvdb_id       INTEGER,
    found_tmdb_id INTEGER
) WITHOUT ROWID;
CREATE TABLE cast_devices (
        receiver_id   TEXT PRIMARY KEY,
        user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name          TEXT NOT NULL,
        platform      TEXT NOT NULL,
        mac           TEXT,
        address       TEXT,
        app_id        TEXT,
        beside_server INTEGER NOT NULL DEFAULT 0,
        seen_at       INTEGER NOT NULL
);
CREATE INDEX idx_cast_devices_user ON cast_devices(user_id);
CREATE TABLE setup (
    id        INTEGER PRIMARY KEY CHECK (id = 1),
    owner     TEXT REFERENCES users(id) ON DELETE SET NULL,
    start     TEXT NOT NULL,
    step      TEXT NOT NULL,
    reached   TEXT NOT NULL,
    ended     INTEGER NOT NULL DEFAULT 0,
    done      TEXT NOT NULL DEFAULT '[]',
    dismissed TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE import_held_plays (
    id          TEXT PRIMARY KEY,
    server_id   TEXT NOT NULL REFERENCES import_servers(id) ON DELETE CASCADE,
    abs_path    TEXT NOT NULL,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    played_at   INTEGER NOT NULL,
    duration_ms INTEGER
) WITHOUT ROWID;
CREATE TABLE profile_title_rules (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id   TEXT NOT NULL,
    rule       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, title_id)
);
CREATE TABLE watch_removals (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id    TEXT NOT NULL,
    kind       TEXT NOT NULL,
    removed_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, item_id, kind)
) WITHOUT ROWID;
CREATE TABLE art_beside (
    subject_kind TEXT NOT NULL,
    subject_id   TEXT NOT NULL,
    role         TEXT NOT NULL,
    library      TEXT NOT NULL,
    picture      TEXT NOT NULL,
    url          TEXT NOT NULL,
    PRIMARY KEY (subject_kind, subject_id, role)
);
CREATE INDEX art_beside_url ON art_beside (url);
CREATE TABLE art_chosen (
    subject_kind TEXT NOT NULL,
    subject_id   TEXT NOT NULL,
    role         TEXT NOT NULL,
    url          TEXT NOT NULL,
    chosen_at    INTEGER NOT NULL,
    PRIMARY KEY (subject_kind, subject_id, role)
);
CREATE TABLE title_edits (
    subject_kind TEXT NOT NULL,
    subject_id   TEXT NOT NULL,
    edit         TEXT NOT NULL,
    edited_at    INTEGER NOT NULL,
    PRIMARY KEY (subject_kind, subject_id)
);
CREATE TABLE text_beside (
    subject_kind TEXT NOT NULL,
    subject_id   TEXT NOT NULL,
    library      TEXT NOT NULL,
    nfo          TEXT NOT NULL,
    modified     INTEGER,
    edit         TEXT NOT NULL, tmdb_id INTEGER, imdb_id TEXT, tvdb_id INTEGER,
    PRIMARY KEY (subject_kind, subject_id)
);
CREATE VIEW title_texts AS
    SELECT subject_kind, subject_id, edit, 0 AS precedence FROM text_beside
    UNION ALL
    SELECT subject_kind, subject_id, edit, 1 AS precedence FROM title_edits;
CREATE VIEW title_shown AS
    SELECT subject_kind, subject_id,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.title') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.title') END)) AS title,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.year') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.year') END)) AS year,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.overview') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.overview') END)) AS overview,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.genres') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.genres') END)) AS genres,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.directors') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.directors') END)) AS directors,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.contentRating') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.contentRating') END)) AS content_rating,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.cast') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.cast') END)) AS actors
      FROM title_texts
     GROUP BY subject_kind, subject_id;
CREATE TABLE people_found (
    name           TEXT PRIMARY KEY NOT NULL,
    tmdb_id        INTEGER,
    profile_url    TEXT,
    profile_source TEXT,
    searched_at    INTEGER NOT NULL
);
CREATE INDEX people_found_profile ON people_found (profile_url);
CREATE TABLE phrase_vectors (
    module  TEXT NOT NULL,
    phrase  TEXT NOT NULL,
    dim     INTEGER NOT NULL,
    vec     BLOB NOT NULL,
    kept_at INTEGER NOT NULL,
    PRIMARY KEY (module, phrase)
);
CREATE INDEX phrase_vectors_kept ON phrase_vectors (kept_at);
CREATE INDEX idx_items_slim ON items(id, kind, show_id, season, episode, duration_ms, absent_since);
CREATE INDEX idx_items_episodes ON items(show_id, absent_since, season, episode, kind, added_at, id);
CREATE INDEX idx_items_newest ON items(added_at, kind, absent_since, id);
CREATE INDEX idx_watched_user_at ON watched(user_id, watched_at, item_id);
CREATE INDEX idx_history_user_item ON play_history(user_id, item_id, ended_at);
CREATE INDEX idx_files_video ON files(item_id, probed, v_width, v_codec);
CREATE INDEX idx_translations_genres ON translations(subject_kind, subject_id, lang, data -> '$.genres');
CREATE TABLE file_chapters (
    file_id  TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    chapters TEXT NOT NULL
);
CREATE TABLE for_you_shown (
    user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id TEXT NOT NULL,
    day      INTEGER NOT NULL,
    PRIMARY KEY (user_id, day, title_id)
) WITHOUT ROWID;
CREATE INDEX for_you_shown_day ON for_you_shown (day);
CREATE TABLE reactions (
    user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id TEXT NOT NULL,
    score    INTEGER NOT NULL CHECK (score IN (-1, 1, 2)),
    at       INTEGER NOT NULL,
    PRIMARY KEY (user_id, title_id)
) WITHOUT ROWID;
CREATE INDEX reactions_user_at ON reactions (user_id, at);
CREATE INDEX idx_notifications_listed
    ON notifications(user_id, COALESCE(updated_at, created_at) DESC)
    WHERE archived_at IS NULL;
CREATE TABLE art_embedded (
    file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    role    TEXT NOT NULL,
    stream  INTEGER NOT NULL,
    url     TEXT NOT NULL,
    PRIMARY KEY (file_id, role)
);
CREATE INDEX art_embedded_url ON art_embedded (url);
CREATE TABLE pictures_read (
    file_id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE
);
CREATE VIEW art_kept AS
    SELECT 'item' AS subject_kind, f.item_id AS subject_id, e.role, e.url, 0 AS precedence
      FROM art_embedded e JOIN files f ON f.id = e.file_id
    UNION ALL
    SELECT subject_kind, subject_id, role, url, 1 AS precedence FROM art_beside
    UNION ALL
    SELECT subject_kind, subject_id, role, url, 2 AS precedence FROM art_chosen;
CREATE TABLE tmdb_answers (
    key     TEXT PRIMARY KEY,
    read_at INTEGER NOT NULL,
    body    TEXT NOT NULL
);
CREATE INDEX tmdb_answers_read_at ON tmdb_answers (read_at);
CREATE TABLE together_rooms (
    id   TEXT PRIMARY KEY,
    body TEXT NOT NULL
);
CREATE TABLE small_downloads (
    item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    at      INTEGER NOT NULL,
    PRIMARY KEY (item_id, user_id)
) WITHOUT ROWID;
CREATE INDEX small_downloads_at ON small_downloads (at);
