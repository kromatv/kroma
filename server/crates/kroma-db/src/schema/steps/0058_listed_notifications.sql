-- A viewer's notifications in the order the list shows them, the newest change
-- first and the archived ones left out, so a page of fifty reads fifty rows and
-- sorts none instead of reading and sorting every row the viewer keeps.
CREATE INDEX idx_notifications_listed
    ON notifications(user_id, COALESCE(updated_at, created_at) DESC)
    WHERE archived_at IS NULL;
ANALYZE notifications;
