//! Portable backup orchestration: DB rows plus the files they reference
//! ([`assets`]), packed into a ZIP ([`archive`]) with an optional encrypted
//! envelope ([`crypto`]).

mod archive;
mod assets;
mod crypto;
mod libraries;
mod private_file;
pub mod schedule;

#[cfg(test)]
mod test_support;

use std::path::Path;

use anyhow::Result;

use crate::db::{self, BackupDoc, Pool};
use crate::services::settings::HeldLibrary;

use archive::{Asset, Assets, Folder};

pub use libraries::Plan;
pub use private_file::write_private;

/// Why an import couldn't proceed mapped to localized HTTP errors by the API.
#[derive(Debug)]
pub enum ImportError {
    PasswordRequired,
    // Also covers a corrupted ciphertext (the AEAD tag failed to verify).
    WrongPassword,
    Invalid(anyhow::Error),
    LibraryListUnreadable,
    Db(anyhow::Error),
}

/// A non-empty `password` wraps the ZIP in an encrypted envelope; import auto-detects.
pub fn export(pool: &Pool, data_dir: &Path, password: Option<&str>) -> Result<Vec<u8>> {
    let doc = db::export_portable(pool, data_dir)?;
    let files = damaged(&doc, data_dir).flatten().flatten().collect();
    let zip = pack(doc, data_dir, files)?;
    match password.filter(|p| !p.is_empty()) {
        Some(pw) => crypto::seal(&zip, pw),
        None => Ok(zip),
    }
}

/// The backup without a password, with the data of every module: a database that
/// cannot be read as one is packed as the file it is. Fails when it cannot be read
/// at all.
pub fn export_whole(pool: &Pool, data_dir: &Path) -> Result<Vec<u8>> {
    let doc = db::export_portable(pool, data_dir)?;
    let files = damaged(&doc, data_dir).collect::<Result<Vec<_>>>()?;
    pack(doc, data_dir, files.into_iter().flatten().collect())
}

fn damaged<'a>(
    doc: &'a BackupDoc,
    data_dir: &'a Path,
) -> impl Iterator<Item = Result<Assets>> + 'a {
    doc.missing_modules.iter().map(move |module| {
        let files = db::module_files(data_dir, module)?;
        let packed = files.into_iter().map(|(name, bytes)| Asset {
            folder: Folder::Damaged,
            name: format!("{module}/{name}"),
            bytes,
        });
        Ok(packed.collect())
    })
}

fn pack(mut doc: BackupDoc, data_dir: &Path, damaged: Assets) -> Result<Vec<u8>> {
    let mut files = assets::gather(&mut doc, data_dir);
    files.extend(damaged);
    archive::write_zip(&doc, &files)
}

/// Accepts an encrypted envelope, a ZIP, or legacy v1 JSON. A `plan` that
/// resets wipes the portable tables first, atomically. Returns per-table row
/// counts.
pub fn import(
    pool: &Pool,
    data_dir: &Path,
    bytes: &[u8],
    password: Option<&str>,
    plan: &Plan,
) -> std::result::Result<Vec<(String, usize)>, ImportError> {
    let (mut doc, files) = decode(bytes, password)?;
    if let Some(list) = libraries::restored_list(&doc, plan)? {
        libraries::restore_list(&mut doc, &list);
    }
    assets::write(data_dir, &files);
    assets::rebase_subtitles(&mut doc, data_dir);
    db::import_portable(pool, data_dir, &doc, plan.reset).map_err(ImportError::Db)
}

/// A backup file as a request brings it, with the password that opens it.
pub struct Backup<'a> {
    pub bytes: &'a [u8],
    pub password: Option<&'a str>,
}

/// The libraries of this server that restoring `backup` under `plan` would
/// remove, read without restoring anything.
pub fn preview(
    pool: &Pool,
    backup: &Backup<'_>,
    plan: &Plan,
) -> std::result::Result<Vec<HeldLibrary>, ImportError> {
    let (doc, _) = decode(backup.bytes, backup.password)?;
    let list = libraries::restored_list(&doc, plan)?;
    libraries::removed(pool, list.as_deref())
}

fn decode(
    bytes: &[u8],
    password: Option<&str>,
) -> std::result::Result<(BackupDoc, Assets), ImportError> {
    if crypto::is_encrypted(bytes) {
        let Some(pw) = password.filter(|p| !p.is_empty()) else {
            return Err(ImportError::PasswordRequired);
        };
        let zip = match crypto::open(bytes, pw) {
            Ok(Some(z)) => z,
            Ok(None) => return Err(ImportError::WrongPassword),
            Err(e) => return Err(ImportError::Invalid(e)),
        };
        return archive::read_zip(&zip).map_err(ImportError::Invalid);
    }
    if bytes.starts_with(b"PK\x03\x04") {
        return archive::read_zip(bytes).map_err(ImportError::Invalid);
    }
    if bytes.iter().copied().find(|b| !b.is_ascii_whitespace()) == Some(b'{') {
        return archive::read_legacy_json(bytes).map_err(ImportError::Invalid);
    }
    Err(ImportError::Invalid(anyhow::anyhow!(
        "unrecognized backup format"
    )))
}

#[cfg(test)]
mod tests {
    use super::test_support::*;
    use super::*;

    fn merge() -> Plan {
        Plan {
            reset: false,
            now: Ok(Vec::new()),
            seed: Vec::new(),
        }
    }

    fn reset() -> Plan {
        Plan {
            reset: true,
            ..merge()
        }
    }
    use crate::infra::image::images_dir;
    use crate::services::subtitles::downloaded_dir;

    #[test]
    fn zip_round_trip_restores_rows_and_avatar() {
        let (src, src_dir) = fresh("src");
        seed_user_with_avatar(&src, src_dir.path());
        let bytes = export(&src, src_dir.path(), None).unwrap();
        assert!(
            bytes.starts_with(b"PK\x03\x04"),
            "unencrypted .kroma is a zip"
        );

        let (dst, dst_dir) = fresh("dst");
        import(&dst, dst_dir.path(), &bytes, None, &merge()).unwrap();
        assert_eq!(user_count(&dst), 1);
        assert_eq!(
            std::fs::read(images_dir(dst_dir.path()).join("av99.webp")).unwrap(),
            b"AVATAR"
        );
    }

    #[test]
    fn a_subtitle_comes_back_with_its_file_under_the_new_data_dir() {
        let (src, src_dir) = fresh("sub-src");
        seed_subtitle(&src, src_dir.path(), "s1", b"WEBVTT\n\nhello");
        let bytes = export(&src, src_dir.path(), None).unwrap();
        let (dst, dst_dir) = fresh("sub-dst");

        import(&dst, dst_dir.path(), &bytes, None, &merge()).unwrap();

        let path = subtitle_path(&dst, "s1").unwrap();
        assert_eq!(
            path,
            downloaded_dir(dst_dir.path())
                .join("s1.vtt")
                .to_string_lossy()
        );
        assert_eq!(std::fs::read(path).unwrap(), b"WEBVTT\n\nhello");
    }

    #[test]
    fn a_damaged_database_is_packed_as_it_is_and_no_restore_puts_it_back() {
        let (src, src_dir) = fresh("damaged-src");
        seed_user_with_avatar(&src, src_dir.path());
        let broken = src_dir.path().join("databases/tv.kroma.broken");
        std::fs::create_dir_all(&broken).unwrap();
        std::fs::write(broken.join("module.sqlite"), "not a database").unwrap();
        let bytes = export(&src, src_dir.path(), None).unwrap();
        let (dst, dst_dir) = fresh("damaged-dst");

        import(&dst, dst_dir.path(), &bytes, None, &merge()).unwrap();

        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();
        assert!(zip.by_name("damaged/tv.kroma.broken/module.sqlite").is_ok());
        assert_eq!(user_count(&dst), 1);
        assert!(!dst_dir.path().join("databases").exists());
    }

    #[test]
    fn encrypted_round_trip_and_password_errors() {
        let (src, src_dir) = fresh("esrc");
        seed_user_with_avatar(&src, src_dir.path());
        let sealed = export(&src, src_dir.path(), Some("hunter2")).unwrap();
        assert!(crypto::is_encrypted(&sealed));

        let (dst, dst_dir) = fresh("edst");
        assert!(matches!(
            import(&dst, dst_dir.path(), &sealed, None, &merge()),
            Err(ImportError::PasswordRequired)
        ));
        assert!(matches!(
            import(&dst, dst_dir.path(), &sealed, Some("nope"), &merge()),
            Err(ImportError::WrongPassword)
        ));
        import(&dst, dst_dir.path(), &sealed, Some("hunter2"), &merge()).unwrap();
        assert_eq!(user_count(&dst), 1);
    }

    #[test]
    fn a_backup_from_before_the_zip_format_still_restores() {
        let (dst, dst_dir) = fresh("legacy");
        let legacy = br#"
{"version":1,"exported_at":"t","assets":{"av99.webp":"4156"},
 "tables":{"users":[{"id":"u1","email":"a@b.c","username":"Al","password_hash":"ph","created_at":"t"}]}}
"#;

        import(&dst, dst_dir.path(), legacy, None, &merge()).unwrap();
        assert_eq!(user_count(&dst), 1);
        assert_eq!(
            std::fs::read(images_dir(dst_dir.path()).join("av99.webp")).unwrap(),
            b"AV"
        );
    }

    #[test]
    fn bytes_that_are_no_backup_at_all_are_named_as_such() {
        let (dst, dst_dir) = fresh("junk");
        for junk in [&b"not a backup"[..], &b""[..], &b"\x89PNG\r\n"[..]] {
            assert!(matches!(
                import(&dst, dst_dir.path(), junk, None, &merge()),
                Err(ImportError::Invalid(_))
            ));
        }
    }

    #[test]
    fn a_truncated_envelope_is_invalid_rather_than_a_wrong_password() {
        let (dst, dst_dir) = fresh("trunc");
        let mut truncated = b"KROMABK1\n".to_vec();
        truncated.extend_from_slice(&[1, 1, 0, 0, 0, 1]);
        assert!(crypto::is_encrypted(&truncated));
        assert!(matches!(
            import(&dst, dst_dir.path(), &truncated, Some("hunter2"), &merge()),
            Err(ImportError::Invalid(_))
        ));
    }

    #[test]
    fn reset_wipes_pre_existing_rows() {
        let (src, src_dir) = fresh("rsrc");
        seed_user_with_avatar(&src, src_dir.path());
        let bytes = export(&src, src_dir.path(), None).unwrap();

        let (dst, dst_dir) = fresh("rdst");
        dst.get().unwrap().execute(
            "INSERT INTO users (id,email,username,password_hash,created_at) VALUES ('keep','k@b.c','K','ph','t')", []).unwrap();

        import(&dst, dst_dir.path(), &bytes, None, &merge()).unwrap();
        assert_eq!(user_count(&dst), 2);
        import(&dst, dst_dir.path(), &bytes, None, &reset()).unwrap();
        assert_eq!(user_count(&dst), 1);
    }
}
