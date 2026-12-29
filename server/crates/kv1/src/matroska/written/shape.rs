use super::super::ebml::{child, children};
use crate::bytes::number;

const PICTURE: u64 = 1;

/// The size the pictures of the film are stored at, and the one they are shown at.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Shape {
    stored: (u64, u64),
    shown: (u64, u64),
}

impl Shape {
    pub(super) fn of(tracks: &[u8]) -> Self {
        let is_picture = |entry: &&[u8]| child(entry, 0x83).map(number) == Some(PICTURE);
        let entries = children(tracks).filter(|(id, _)| *id == 0xAE);
        let picture = entries.map(|(_, entry)| entry).find(is_picture);
        let picture = picture
            .and_then(|entry| child(entry, 0xE0))
            .unwrap_or_default();
        let side = |id| child(picture, id).map(number);
        let stored = (side(0xB0).unwrap_or(0), side(0xBA).unwrap_or(0));
        Self {
            stored,
            shown: (
                side(0x54B0).unwrap_or(stored.0),
                side(0x54BA).unwrap_or(stored.1),
            ),
        }
    }

    /// Width over height of a frame of `size` pixels laid over the film.
    pub(super) fn ratio(self, size: (u16, u16)) -> f64 {
        let size = (u64::from(size.0), u64::from(size.1));
        let laid = if size == self.stored {
            self.shown
        } else {
            size
        };
        let (wide, high) = if laid.0 == 0 || laid.1 == 0 {
            size
        } else {
            laid
        };
        wide as f64 / high.max(1) as f64
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::matroska::testing::{element, value};

    fn film(sides: &[Vec<u8>]) -> Vec<u8> {
        let sound = element(0xAE, &[&value(0x83, 2)]);
        let picture = element(0xAE, &[&value(0x83, 1), &element(0xE0, &[&sides.concat()])]);
        [sound, picture].concat()
    }

    #[test]
    fn a_frame_as_large_as_the_film_is_shown_in_the_films_shape() {
        let dvd = [
            value(0xB0, 720),
            value(0xBA, 576),
            value(0x54B0, 1024),
            value(0x54BA, 576),
        ];

        let shape = Shape::of(&film(&dvd));

        assert_eq!(shape.ratio((720, 576)), 1024.0 / 576.0);
    }

    #[test]
    fn a_frame_of_another_size_than_the_film_has_square_pixels() {
        let cropped = [value(0xB0, 1920), value(0xBA, 800)];

        let shape = Shape::of(&film(&cropped));

        assert_eq!(shape.ratio((1920, 1080)), 1920.0 / 1080.0);
        assert_eq!(shape.ratio((1920, 800)), 2.4);
    }

    #[test]
    fn a_film_that_says_nothing_of_its_shape_leaves_the_frames_as_they_are() {
        let shape = Shape::of(&[]);

        assert_eq!(shape.ratio((720, 480)), 1.5);
        assert_eq!(
            Shape::of(&film(&[
                value(0xB0, 720),
                value(0xBA, 480),
                value(0x54B0, 0)
            ]))
            .ratio((720, 480)),
            1.5
        );
        assert_eq!(shape.ratio((720, 0)), 720.0);
    }
}
