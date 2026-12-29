ANALYZE sqlite_schema;

WITH typical(tbl, idx, stat) AS (VALUES
    ('items', 'idx_items_added', '5000 2'),
    ('items', 'idx_items_episodes', '5000 31 31 12 1 1 1 1'),
    ('items', 'idx_items_kind', '5000 2500'),
    ('items', 'idx_items_library', '5000 2500'),
    ('items', 'idx_items_newest', '5000 2 2 2 1'),
    ('items', 'idx_items_show', '5000 31 12 1'),
    ('items', 'idx_items_slim', '5000 1 1 1 1 1 1 1'),
    ('items', 'sqlite_autoindex_items_1', '5000 1'),
    ('files', 'idx_files_abs', '5000 1'),
    ('files', 'idx_files_item', '5000 1'),
    ('files', 'idx_files_probed', '5000 5000'),
    ('files', 'idx_files_video', '5000 1 1 1 1'),
    ('files', 'sqlite_autoindex_files_1', '5000 1'),
    ('files', 'sqlite_autoindex_files_2', '5000 1'),
    ('shows', 'idx_shows_library', '160 160'),
    ('shows', 'sqlite_autoindex_shows_1', '160 1'),
    ('progress', 'idx_progress_user', '600 200 1'),
    ('progress', 'sqlite_autoindex_progress_1', '600 200 1'),
    ('watched', 'idx_watched_user', '600 200'),
    ('watched', 'idx_watched_user_at', '600 200 1 1'),
    ('watched', 'sqlite_autoindex_watched_1', '600 200 1'),
    ('markers', 'sqlite_autoindex_markers_1', '8000 2 1'),
    ('audio_analysis', 'sqlite_autoindex_audio_analysis_1', '5000 1 1'),
    ('translations', 'idx_translations_genres', '10000 3300 2 1 1'),
    ('translations', 'idx_translations_lang', '10000 3300 1700'),
    ('translations', 'sqlite_autoindex_translations_1', '10000 3300 2 1'),
    ('item_vectors', 'idx_item_vectors_updated', '1100 1'),
    ('item_vectors', 'sqlite_autoindex_item_vectors_1', '1100 1'),
    ('people_found', 'people_found_profile', '14000 1'),
    ('people_found', 'sqlite_autoindex_people_found_1', '14000 1'))
INSERT INTO sqlite_stat1 (tbl, idx, stat)
SELECT typical.tbl, typical.idx, typical.stat
FROM typical JOIN sqlite_schema AS made ON made.type = 'index' AND made.name = typical.idx
WHERE typical.tbl NOT IN (SELECT tbl FROM sqlite_stat1);

ANALYZE sqlite_schema;
