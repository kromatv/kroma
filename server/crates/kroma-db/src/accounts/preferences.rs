//! What a user chose: their avatar and their languages.

use anyhow::Result;
use rusqlite::params;

use crate::Pool;

const AVATARS: &str = "SELECT avatar_url FROM users WHERE avatar_url IS NOT NULL";

/// Uploaded avatars live in the same `images` dir as the regenerable art cache,
/// so the cleanup job uses this to spare them — they can't be re-downloaded.
pub fn avatar_urls(pool: &Pool) -> Result<Vec<String>> {
    pool.query_map(AVATARS, [], |r| r.get(0))
}

const SET_AVATAR: &str = "UPDATE users SET avatar_url = ?2 WHERE id = ?1";

pub fn set_user_avatar(pool: &Pool, user_id: &str, avatar_url: Option<&str>) -> Result<()> {
    pool.write(SET_AVATAR, params![user_id, avatar_url])
}

const SET_LANGUAGE: &str = "UPDATE users SET language = ?2 WHERE id = ?1";

pub fn set_user_language(pool: &Pool, user_id: &str, language: Option<&str>) -> Result<()> {
    pool.write(SET_LANGUAGE, params![user_id, language])
}

const SET_AUDIO_LANGUAGE: &str = "UPDATE users SET audio_language = ?2 WHERE id = ?1";

pub fn set_user_audio_language(pool: &Pool, user_id: &str, language: Option<&str>) -> Result<()> {
    pool.write(SET_AUDIO_LANGUAGE, params![user_id, language])
}

const SET_SUBTITLE_LANGUAGE: &str = "UPDATE users SET subtitle_language = ?2 WHERE id = ?1";

/// The sentinel `"off"` is a stored value meaning "force subtitles off".
pub fn set_user_subtitle_language(
    pool: &Pool,
    user_id: &str,
    language: Option<&str>,
) -> Result<()> {
    pool.write(SET_SUBTITLE_LANGUAGE, params![user_id, language])
}

/// The newest release whose notes this account has been shown, if any.
pub fn whats_new_seen(pool: &Pool, user_id: &str) -> Result<Option<String>> {
    let conn = pool.get()?;
    let seen = conn.query_row(
        "SELECT whats_new_seen FROM users WHERE id = ?1",
        params![user_id],
        |r| r.get::<_, Option<String>>(0),
    )?;
    Ok(seen)
}

const SET_WHATS_NEW_SEEN: &str = "UPDATE users SET whats_new_seen = ?2 WHERE id = ?1";

pub fn set_whats_new_seen(pool: &Pool, user_id: &str, version: &str) -> Result<()> {
    pool.write(SET_WHATS_NEW_SEEN, params![user_id, version])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::accounts::test_support::*;
    use crate::accounts::user_by_id;

    #[test]
    fn avatar_get_set_and_urls() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        assert!(avatar_urls(&p).unwrap().is_empty());
        set_user_avatar(&p, &u.id, Some("/api/images/av.webp")).unwrap();
        assert_eq!(
            avatar_urls(&p).unwrap(),
            vec!["/api/images/av.webp".to_string()]
        );
        assert_eq!(
            user_by_id(&p, &u.id)
                .unwrap()
                .unwrap()
                .avatar_url
                .as_deref(),
            Some("/api/images/av.webp")
        );
        set_user_avatar(&p, &u.id, None).unwrap();
        assert!(avatar_urls(&p).unwrap().is_empty());
    }

    #[test]
    fn language_preferences_round_trip() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        set_user_language(&p, &u.id, Some("fr")).unwrap();
        set_user_audio_language(&p, &u.id, Some("ja")).unwrap();
        set_user_subtitle_language(&p, &u.id, Some("off")).unwrap();
        let got = user_by_id(&p, &u.id).unwrap().unwrap();
        assert_eq!(got.language.as_deref(), Some("fr"));
        assert_eq!(got.audio_language.as_deref(), Some("ja"));
        assert_eq!(got.subtitle_language.as_deref(), Some("off"));
        set_user_language(&p, &u.id, None).unwrap();
        assert!(user_by_id(&p, &u.id).unwrap().unwrap().language.is_none());
    }

    #[test]
    fn the_last_release_seen_starts_empty_and_reads_back_what_was_set() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        let before = whats_new_seen(&p, &u.id).unwrap();

        set_whats_new_seen(&p, &u.id, "0.1.39").unwrap();

        assert_eq!(before, None);
        assert_eq!(
            whats_new_seen(&p, &u.id).unwrap().as_deref(),
            Some("0.1.39")
        );
    }

    #[test]
    fn reading_the_last_release_seen_of_an_unknown_account_is_an_error() {
        let p = pool();

        let seen = whats_new_seen(&p, "nobody");

        assert!(seen.is_err());
    }
}
