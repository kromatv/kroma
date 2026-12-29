//! The backup container: a real ZIP holding `backup.json` (the table dump,
//! deflate-compressed at max level, since repetitive text shrinks a lot),
//! `assets/<name>` for user-uploaded avatars (stored as-is, WebP is already
//! compressed), `subtitles/<name>` for WebVTT (deflated) and
//! `damaged/<module>/<name>` for a module's database that could not be read. Also
//! reads the legacy v1 format (raw JSON with avatars hex-embedded) so old backups still
//! import.

use std::io::{Cursor, Read, Write};

use anyhow::{bail, Context, Result};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::db::BackupDoc;

/// The folder a packed file sits in, which is also where a restore puts it back.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Folder {
    Images,
    Subtitles,
    /// Databases no row could be read from, for someone to repair. A restore
    /// leaves them in the archive.
    Damaged,
}

impl Folder {
    const RESTORED: [Self; 2] = [Self::Images, Self::Subtitles];

    fn prefix(self) -> &'static str {
        match self {
            Self::Images => "assets/",
            Self::Subtitles => "subtitles/",
            Self::Damaged => "damaged/",
        }
    }

    fn compression(self) -> CompressionMethod {
        match self {
            Self::Images => CompressionMethod::Stored,
            Self::Subtitles | Self::Damaged => CompressionMethod::Deflated,
        }
    }
}

/// One file packed beside the rows.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Asset {
    pub folder: Folder,
    pub name: String,
    pub bytes: Vec<u8>,
}

/// The files a backup packs beside its rows.
pub type Assets = Vec<Asset>;

const MANIFEST: &str = "backup.json";
// A ZIP's header states an uncompressed size it need not honour, so the bound
// has to be on what is actually inflated. Well past any real backup, and far
// short of exhausting the box the import runs on.
const MAX_INFLATED: u64 = 512 * 1024 * 1024;

/// Serialize a backup to ZIP bytes: `backup.json` plus one entry per file, in its folder.
pub fn write_zip(doc: &BackupDoc, assets: &Assets) -> Result<Vec<u8>> {
    let mut zw = ZipWriter::new(Cursor::new(Vec::new()));
    let json_opts = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .compression_level(Some(9));

    zw.start_file(MANIFEST, json_opts)?;
    zw.write_all(&serde_json::to_vec_pretty(doc)?)?;
    for asset in assets {
        let opts = SimpleFileOptions::default().compression_method(asset.folder.compression());
        zw.start_file(format!("{}{}", asset.folder.prefix(), asset.name), opts)?;
        zw.write_all(&asset.bytes)?;
    }
    Ok(zw.finish()?.into_inner())
}

/// Read a ZIP backup → the document + its asset files.
pub fn read_zip(bytes: &[u8]) -> Result<(BackupDoc, Assets)> {
    read_zip_within(bytes, MAX_INFLATED)
}

fn read_zip_within(bytes: &[u8], mut budget: u64) -> Result<(BackupDoc, Assets)> {
    let mut za = ZipArchive::new(Cursor::new(bytes)).context("open backup zip")?;
    let mut doc: Option<BackupDoc> = None;
    let mut assets = Assets::new();
    for i in 0..za.len() {
        let mut entry = za.by_index(i)?;
        let Some(place) = Place::of(&entry.name()?) else {
            continue;
        };
        let bytes = inflate(&mut entry, budget)?;
        budget -= bytes.len() as u64;
        match place {
            Place::Manifest => {
                doc = Some(serde_json::from_slice(&bytes).context("parse backup.json")?);
            }
            Place::Asset(folder, name) => assets.push(Asset {
                folder,
                name,
                bytes,
            }),
        }
    }
    Ok((doc.context("backup.json missing from archive")?, assets))
}

enum Place {
    Manifest,
    Asset(Folder, String),
}

impl Place {
    fn of(entry: &str) -> Option<Self> {
        if entry == MANIFEST {
            return Some(Self::Manifest);
        }
        Folder::RESTORED.into_iter().find_map(|folder| {
            let name = entry.strip_prefix(folder.prefix())?;
            (!name.is_empty()).then(|| Self::Asset(folder, name.to_string()))
        })
    }
}

fn inflate(entry: &mut impl Read, budget: u64) -> Result<Vec<u8>> {
    let mut bytes = Vec::new();
    let read = entry.take(budget + 1).read_to_end(&mut bytes)? as u64;
    if read > budget {
        bail!("backup archive inflates past what an import will read");
    }
    Ok(bytes)
}

/// Read a legacy v1 backup (raw JSON with avatars hex-embedded in `doc.assets`).
pub fn read_legacy_json(bytes: &[u8]) -> Result<(BackupDoc, Assets)> {
    let doc: BackupDoc = serde_json::from_slice(bytes).context("parse legacy backup json")?;
    let assets = doc
        .assets
        .iter()
        .filter_map(|(n, h)| {
            Some(Asset {
                folder: Folder::Images,
                name: n.clone(),
                bytes: hex::decode(h).ok()?,
            })
        })
        .collect();
    Ok((doc, assets))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    fn doc() -> BackupDoc {
        let mut tables = BTreeMap::new();
        let mut row = serde_json::Map::new();
        row.insert("id".into(), serde_json::json!("u1"));
        tables.insert("users".to_string(), vec![row]);
        BackupDoc {
            version: 1,
            exported_at: "t".into(),
            tables,
            assets: BTreeMap::new(),
            modules: BTreeMap::new(),
            missing_modules: Vec::new(),
        }
    }

    fn asset(folder: Folder, name: &str, bytes: &[u8]) -> Asset {
        Asset {
            folder,
            name: name.to_string(),
            bytes: bytes.to_vec(),
        }
    }

    #[test]
    fn zip_round_trip_carries_doc_and_assets() {
        let assets = vec![
            asset(Folder::Images, "ab12.webp", b"WEBP"),
            asset(Folder::Subtitles, "cd34.vtt", b"WEBVTT"),
        ];
        let bytes = write_zip(&doc(), &assets).unwrap();
        assert_eq!(&bytes[..4], b"PK\x03\x04", "is a real zip");

        let (back, got) = read_zip(&bytes).unwrap();
        assert_eq!(back.tables["users"][0]["id"], serde_json::json!("u1"));
        assert_eq!(got, assets);
    }

    #[test]
    fn an_archive_that_inflates_past_the_budget_is_refused_rather_than_read() {
        let assets = vec![asset(Folder::Images, "big.webp", &[0u8; 64 * 1024])];
        let bytes = write_zip(&doc(), &assets).unwrap();

        let err = read_zip_within(&bytes, 4096).unwrap_err();

        assert!(err.to_string().contains("inflates past"), "{err}");
    }

    #[test]
    fn an_archive_that_inflates_to_the_budget_and_no_further_is_read() {
        let bytes = write_zip(&doc(), &vec![]).unwrap();
        let whole = serde_json::to_vec_pretty(&doc()).unwrap().len() as u64;

        assert!(read_zip_within(&bytes, whole).is_ok());
        assert!(read_zip_within(&bytes, whole - 1).is_err());
    }

    #[test]
    fn an_entry_that_is_neither_the_manifest_nor_an_asset_is_never_inflated() {
        let mut zw = ZipWriter::new(Cursor::new(Vec::new()));
        zw.start_file("padding.bin", SimpleFileOptions::default())
            .unwrap();
        zw.write_all(&vec![0u8; 64 * 1024]).unwrap();
        zw.start_file(MANIFEST, SimpleFileOptions::default())
            .unwrap();
        zw.write_all(&serde_json::to_vec(&doc()).unwrap()).unwrap();
        let bytes = zw.finish().unwrap().into_inner();

        let (back, assets) = read_zip_within(&bytes, 4096).unwrap();

        assert_eq!(back.tables["users"][0]["id"], serde_json::json!("u1"));
        assert!(assets.is_empty());
    }

    #[test]
    fn legacy_json_decodes_hex_assets() {
        let mut d = doc();
        d.assets.insert("ab12.webp".into(), hex::encode(b"WEBP"));
        let bytes = serde_json::to_vec(&d).unwrap();
        let (_, got) = read_legacy_json(&bytes).unwrap();
        assert_eq!(got, vec![asset(Folder::Images, "ab12.webp", b"WEBP")]);
    }
}
