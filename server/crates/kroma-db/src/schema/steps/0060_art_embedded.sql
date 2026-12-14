-- The pictures a probe found inside each file and kept as its title's art
-- (MEDIA-58): a Matroska attachment, an MP4 cover. They come behind the ones
-- beside the title's files and the ones an admin chose, and before fetched
-- art. `pictures_read` names every file whose pictures were read, so the files
-- probed before are read once.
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
DROP VIEW art_kept;
CREATE VIEW art_kept AS
    SELECT 'item' AS subject_kind, f.item_id AS subject_id, e.role, e.url, 0 AS precedence
      FROM art_embedded e JOIN files f ON f.id = e.file_id
    UNION ALL
    SELECT subject_kind, subject_id, role, url, 1 AS precedence FROM art_beside
    UNION ALL
    SELECT subject_kind, subject_id, role, url, 2 AS precedence FROM art_chosen;
