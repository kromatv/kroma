-- What a join, a count, a show's episode list or the newest titles read of a
-- title, when a viewer marked one watched, what each play was of, how wide each
-- file's picture is, and the genres a title carries in each language, in narrow
-- indexes, so the home reads none of them from the title's metadata, a file's
-- tracks or a translation's text on disk. A translation that is not JSON is
-- dropped first: no reader can parse it, and it would fail the genres index.
-- The tables are analyzed at once, or the planner keeps choosing the indexes it
-- has statistics for until the nightly tidy.
CREATE INDEX idx_items_slim ON items(id, kind, show_id, season, episode, duration_ms, absent_since);
CREATE INDEX idx_items_episodes ON items(show_id, absent_since, season, episode, kind, added_at, id);
CREATE INDEX idx_items_newest ON items(added_at, kind, absent_since, id);
CREATE INDEX idx_watched_user_at ON watched(user_id, watched_at, item_id);
CREATE INDEX idx_history_user_item ON play_history(user_id, item_id, ended_at);
CREATE INDEX idx_files_video ON files(item_id, probed, v_width, v_codec);
DELETE FROM translations WHERE NOT json_valid(data);
CREATE INDEX idx_translations_genres ON translations(subject_kind, subject_id, lang, data -> '$.genres');
PRAGMA analysis_limit = 2000;
ANALYZE items;
ANALYZE watched;
ANALYZE play_history;
ANALYZE translations;
ANALYZE files;
PRAGMA analysis_limit = 0;
