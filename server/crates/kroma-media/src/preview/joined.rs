use crate::hls::boxes::{children, first, read_u32, top, Child};

const TABLES: [&[u8; 4]; 3] = [b"mdia", b"minf", b"stbl"];
const HEADER: usize = 8;
const TRACK_ID: usize = 12;
const PICTURE: u32 = 1;
const SOUND: u32 = 2;

/// The one file a player reads, from a picture and the sound to play under it,
/// each an MP4 of its own. Every shot comes right after its sound, so the first
/// one starts from the first bytes. `None` when either is not a file
/// [`write`](super::write) or [`sounds`](super::sounds) made.
pub fn joined(picture: &[u8], sound: &[u8]) -> Option<Vec<u8>> {
    let turns = Turns::of(Track::read(picture)?, Track::read(sound)?)?;
    let from = turns.opening(0)?.len() + HEADER;
    Some([turns.opening(from)?, boxed(b"mdat", &turns.data())?].concat())
}

struct Turns<'a> {
    picture: Track<'a>,
    sound: Track<'a>,
    seen: Vec<Chunk<'a>>,
    heard: Vec<Chunk<'a>>,
}

impl<'a> Turns<'a> {
    fn of(picture: Track<'a>, sound: Track<'a>) -> Option<Self> {
        let shots = picture.shots();
        let along = |shot: &usize| shot * sound.samples.len() / picture.samples.len();
        let heard: Vec<usize> = shots.iter().map(along).collect();
        Some(Self {
            seen: picture.cut_at(&shots)?,
            heard: sound.cut_at(&heard)?,
            picture,
            sound,
        })
    }

    fn opening(&self, from: usize) -> Option<Vec<u8>> {
        let Self { picture, sound, .. } = self;
        let (heard_at, seen_at) = places(from, &self.heard, &self.seen)?;
        let tracks = [
            picture.header()?,
            picture.rebuilt(&picture.trak, &Laid(PICTURE, &self.seen, &seen_at))?,
            sound.rebuilt(&sound.trak, &Laid(SOUND, &self.heard, &heard_at))?,
        ];
        let ftyp = picture.whole(&top(picture.file, b"ftyp")?)?;
        Some([ftyp, boxed(b"moov", &tracks.concat())?].concat())
    }

    fn data(&self) -> Vec<u8> {
        let turns = self.heard.iter().zip(&self.seen);
        let data: Vec<&[u8]> = turns
            .flat_map(|(heard, seen)| [heard.data, seen.data])
            .collect();
        data.concat()
    }
}

struct Track<'a> {
    file: &'a [u8],
    trak: Child,
    samples: Vec<usize>,
    data: &'a [u8],
}

struct Chunk<'a> {
    samples: u32,
    data: &'a [u8],
}

struct Laid<'a>(u32, &'a [Chunk<'a>], &'a [u32]);

impl<'a> Track<'a> {
    fn read(file: &'a [u8]) -> Option<Self> {
        let trak = first(file, &top(file, b"moov")?, b"trak")?;
        let samples = sizes(file, &table(file, &trak, b"stsz")?)?;
        let data = file.get(top(file, b"mdat")?.inner())?;
        let whole = !samples.is_empty() && samples.iter().sum::<usize>() == data.len();
        whole.then_some(Self {
            file,
            trak,
            samples,
            data,
        })
    }

    fn shots(&self) -> Vec<usize> {
        let keys = table(self.file, &self.trak, b"stss")
            .and_then(|stss| numbers(self.file, stss.body + 4))
            .unwrap_or_default();
        let later = keys.into_iter().skip(1).map(|key| key.saturating_sub(1));
        std::iter::once(0).chain(later).collect()
    }

    fn cut_at(&self, starts: &[usize]) -> Option<Vec<Chunk<'a>>> {
        let later = starts.iter().skip(1).copied();
        let ends = later.chain([self.samples.len()]);
        let mut left = self.data;
        let chunks = starts.iter().zip(ends).map(|(start, end)| {
            let samples = self.samples.get(*start..end)?;
            let (data, rest) = left.split_at_checked(samples.iter().sum())?;
            left = rest;
            Some(Chunk {
                samples: u32::try_from(samples.len()).ok()?,
                data,
            })
        });
        chunks.collect()
    }

    fn header(&self) -> Option<Vec<u8>> {
        let mvhd = first(self.file, &top(self.file, b"moov")?, b"mvhd")?;
        let mut header = self.whole(&mvhd)?;
        *header.last_chunk_mut()? = (SOUND + 1).to_be_bytes();
        Some(header)
    }

    fn whole(&self, child: &Child) -> Option<Vec<u8>> {
        Some(self.file.get(child.start..child.inner().end)?.to_vec())
    }

    fn numbered(&self, tkhd: &Child, id: u32) -> Option<Vec<u8>> {
        let mut header = self.whole(tkhd)?;
        let field = header.get_mut(HEADER + TRACK_ID..)?;
        *field.first_chunk_mut()? = id.to_be_bytes();
        Some(header)
    }

    fn rebuilt(&self, child: &Child, laid: &Laid) -> Option<Vec<u8>> {
        let Laid(id, chunks, places) = laid;
        match &child.kind {
            b"trak" | b"mdia" | b"minf" | b"stbl" => {
                let inside = children(self.file, child.inner());
                let parts: Option<Vec<_>> = inside.map(|part| self.rebuilt(&part, laid)).collect();
                boxed(&child.kind, &parts?.concat())
            }
            b"tkhd" => self.numbered(child, *id),
            b"stsc" => listed(
                &child.kind,
                (1..).zip(*chunks).map(|(nth, chunk)| [nth, chunk.samples, 1]),
            ),
            b"stco" => listed(&child.kind, places.iter().map(|place| [*place])),
            _ => self.whole(child),
        }
    }
}

fn places(from: usize, heard: &[Chunk], seen: &[Chunk]) -> Option<(Vec<u32>, Vec<u32>)> {
    let mut at = from;
    let turns = heard.iter().zip(seen).map(|(heard, seen)| {
        let first = u32::try_from(at).ok()?;
        let second = u32::try_from(at + heard.data.len()).ok()?;
        at += heard.data.len() + seen.data.len();
        Some((first, second))
    });
    turns.collect()
}

fn table(file: &[u8], trak: &Child, kind: &[u8; 4]) -> Option<Child> {
    let path = TABLES.into_iter().chain([kind]);
    path.into_iter()
        .try_fold(*trak, |parent, kind| first(file, &parent, kind))
}

fn sizes(file: &[u8], stsz: &Child) -> Option<Vec<usize>> {
    match read_u32(file, stsz.body + 4)? {
        0 => numbers(file, stsz.body + 8),
        same => {
            let count = usize::try_from(read_u32(file, stsz.body + 8)?).ok()?;
            Some(vec![usize::try_from(same).ok()?; count])
        }
    }
}

fn numbers(file: &[u8], at: usize) -> Option<Vec<usize>> {
    let count = usize::try_from(read_u32(file, at)?).ok()?;
    (1..=count)
        .map(|nth| usize::try_from(read_u32(file, at + nth * 4)?).ok())
        .collect()
}

fn listed<const N: usize>(
    kind: &[u8; 4],
    rows: impl Iterator<Item = [u32; N]>,
) -> Option<Vec<u8>> {
    let rows: Vec<[u32; N]> = rows.collect();
    let count = u32::try_from(rows.len()).ok()?;
    let fields = [0, count].into_iter().chain(rows.into_iter().flatten());
    let body: Vec<u8> = fields.flat_map(u32::to_be_bytes).collect();
    boxed(kind, &body)
}

fn boxed(kind: &[u8; 4], body: &[u8]) -> Option<Vec<u8>> {
    let size = u32::try_from(body.len() + HEADER).ok()?;
    Some([&size.to_be_bytes()[..], kind, body].concat())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn samples_that_all_weigh_the_same_are_told_once_for_all() {
        let fields = [0_u32, 6, 3].map(u32::to_be_bytes).concat();
        let alike = boxed(b"stsz", &fields).unwrap();
        let stsz = top(&alike, b"stsz").unwrap();

        assert_eq!(sizes(&alike, &stsz), Some(vec![6; 3]));
    }
}
