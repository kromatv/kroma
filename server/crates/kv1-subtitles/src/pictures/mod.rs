mod bitmap;
mod dvd;
mod pgs;
mod png;
#[cfg(test)]
mod testing;

use bitmap::Bitmap;
use dvd::Dvd;
use pgs::Pgs;

/// The reader of a track of pictures.
pub struct Pictures(Reader);

enum Reader {
    Pgs(Pgs),
    Dvd(Dvd),
}

/// What a track shows from one moment on.
#[derive(Debug, Default)]
pub struct Drawn {
    /// How wide and how high the picture of the film is that `pictures` are placed on.
    pub screen: (u16, u16),
    /// How many milliseconds after its time it comes up.
    pub after: i64,
    /// How many milliseconds it stays. `None` for until the next.
    pub lasting: Option<i64>,
    /// None where the screen is cleared.
    pub pictures: Vec<Picture>,
}

/// One picture and its place.
#[derive(Debug)]
pub struct Picture {
    /// How many pixels of the screen are left of it.
    pub x: u16,
    /// How many are above it.
    pub y: u16,
    /// How many it is wide.
    pub width: u16,
    /// How many it is high.
    pub height: u16,
    bitmap: Bitmap,
}

impl Picture {
    // `None` for one nothing is seen of.
    fn of((x, y): (u16, u16), bitmap: &Bitmap) -> Option<Self> {
        let ((left, top), bitmap) = bitmap.trimmed()?;
        let (width, height) = bitmap.size();
        Some(Self {
            x: x.saturating_add(left),
            y: y.saturating_add(top),
            width,
            height,
            bitmap,
        })
    }

    /// The picture as a PNG file.
    pub fn png(&self) -> Vec<u8> {
        png::written(&self.bitmap)
    }
}

impl Pictures {
    /// The one of a track Matroska names `codec`, whose decoder is told `config`
    /// first. `None` for lines and for what is not read here.
    pub fn of(codec: &str, config: &[u8]) -> Option<Self> {
        match codec {
            "S_HDMV/PGS" => Some(Self(Reader::Pgs(Pgs::default()))),
            "S_VOBSUB" => Some(Self(Reader::Dvd(Dvd::read(&String::from_utf8_lossy(
                config,
            ))))),
            _ => None,
        }
    }

    /// Whether `bytes` can be shown without those before it.
    pub fn stands_alone(&self, bytes: &[u8]) -> bool {
        match &self.0 {
            Reader::Pgs(_) => pgs::stands_alone(bytes),
            Reader::Dvd(_) => true,
        }
    }

    /// What is shown once `bytes` are read. `None` where they change nothing, or
    /// are damaged.
    pub fn read(&mut self, bytes: &[u8]) -> Option<Drawn> {
        match &mut self.0 {
            Reader::Pgs(pgs) => pgs.read(bytes),
            Reader::Dvd(dvd) => dvd.read_one(bytes),
        }
    }
}

#[cfg(test)]
mod tests;
