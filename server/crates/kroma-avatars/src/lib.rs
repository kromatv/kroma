//! The pictures of the avatars an account can wear, built into the binary.
//!
//! An avatar has three files in `pictures/`: `ID.webp` is 512 pixels wide,
//! `ID.small.webp` 192, and `ID.avif` is the same Kromie moving. They are
//! rendered in kromatv/kroma-art, `avatars/`; `kroma_domain::AVATAR_ROWS` says
//! which ones are offered.

static PICTURES: &[(&str, &[u8])] = include!(concat!(env!("OUT_DIR"), "/pictures.rs"));

/// The widest a small still is.
const SMALL: u32 = 192;

/// A file of an avatar, and what it is served as.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Picture {
    pub bytes: &'static [u8],
    pub content_type: &'static str,
}

/// The file called `name`, `ID.webp` or `ID.avif`. A still asked for at `width`
/// pixels or fewer comes from the small one where that is enough.
pub fn picture(name: &str, width: Option<u32>) -> Option<Picture> {
    let (id, kind) = name.rsplit_once('.')?;
    match kind {
        "avif" => file(name, "image/avif"),
        "webp" if width.is_some_and(|width| width <= SMALL) => {
            file(&format!("{id}.small.webp"), "image/webp")
        }
        "webp" => file(name, "image/webp"),
        _ => None,
    }
}

fn file(name: &str, content_type: &'static str) -> Option<Picture> {
    let at = PICTURES.binary_search_by(|(held, _)| (*held).cmp(name)).ok()?;
    Some(Picture {
        bytes: PICTURES[at].1,
        content_type,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    use kroma_domain::AVATAR_ROWS;

    fn offered() -> impl Iterator<Item = &'static str> {
        AVATAR_ROWS.iter().flat_map(|row| row.avatars).copied()
    }

    #[test]
    fn every_avatar_offered_has_its_three_pictures_and_nothing_else_is_shipped() {
        for id in offered() {
            assert!(picture(&format!("{id}.webp"), None).is_some(), "{id}");
            assert!(picture(&format!("{id}.webp"), Some(160)).is_some(), "{id}");
            assert!(picture(&format!("{id}.avif"), None).is_some(), "{id}");
        }

        assert_eq!(PICTURES.len(), 3 * offered().count());
    }

    #[test]
    fn a_small_disc_gets_the_small_still() {
        let small = picture("wave.webp", Some(192)).unwrap();
        let large = picture("wave.webp", Some(193)).unwrap();

        assert!(small.bytes.len() < large.bytes.len());
        assert_eq!(picture("wave.webp", None), Some(large));
        assert_eq!(large.content_type, "image/webp");
    }

    #[test]
    fn the_moving_picture_has_one_size() {
        let moving = picture("wave.avif", Some(44)).unwrap();

        assert_eq!(moving.content_type, "image/avif");
        assert_eq!(&moving.bytes[4..8], b"ftyp");
    }

    #[test]
    fn a_name_that_is_not_a_picture_finds_nothing() {
        for name in ["wave", "wave.png", "nobody.webp", "../wave.webp", ""] {
            assert_eq!(picture(name, None), None, "{name}");
        }
    }
}
