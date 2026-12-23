ALTER TABLE download_clients ADD COLUMN remote_folder TEXT NOT NULL DEFAULT '';
ALTER TABLE download_clients ADD COLUMN local_folder TEXT NOT NULL DEFAULT '';
