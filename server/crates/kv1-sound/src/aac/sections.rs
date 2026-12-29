use super::bands::MOST;
use super::books::{COUNT, cost};
use super::writer::Writer;

// The most bands a group has.
const BANDS: usize = 52;
// How many bits the number of a book takes.
const BOOK: u32 = 4;
// What no sound costs in the books worth writing it in, for each four lines.
const SILENT: [(usize, u32); 6] = [(0, 0), (1, 1), (3, 1), (5, 2), (7, 2), (8, 10)];
const NEVER: u32 = u32::MAX / 4;

/// The book of each band, chosen for all the bands of a group together: bands
/// that follow each other in one book say it only once.
pub(super) struct Sections {
    books: [usize; MOST],
    bands: usize,
    /// How many bits the length of a run takes.
    width: u32,
}

impl Sections {
    /// `least` is the first book that has a code for each band, and `lines` what
    /// is in it.
    #[inline(always)]
    pub(super) fn choose<'l>(
        least: &[usize],
        (bands, width): (usize, u32),
        lines: impl Fn(usize) -> &'l [i32],
    ) -> Self {
        let mut books = [0; MOST];
        for (group, least) in least.chunks_exact(bands).enumerate() {
            let first = group * bands;
            let costs = |band: usize| costs(lines(first + band), least[band]);
            cheapest(&mut books[first..][..bands], BOOK + width, costs);
        }
        Self {
            books,
            bands,
            width,
        }
    }

    pub(super) fn book(&self, cell: usize) -> usize {
        self.books[cell]
    }

    pub(super) fn write(&self, out: &mut Writer, count: usize) {
        let longest = (1 << self.width) - 1;
        for group in self.books[..count].chunks_exact(self.bands) {
            for run in group.chunk_by(|one, next| one == next) {
                out.put(run[0] as u32, BOOK);
                (0..run.len() / longest).for_each(|_| out.put(longest as u32, self.width));
                out.put((run.len() % longest) as u32, self.width);
            }
        }
    }
}

#[inline(always)]
fn costs(lines: &[i32], least: usize) -> [u32; COUNT] {
    const TRIED: usize = 4;
    let mut costs = [NEVER; COUNT];
    if least == 0 {
        SILENT
            .iter()
            .for_each(|(book, bits)| costs[*book] = lines.len() as u32 / 4 * bits);
    } else {
        let tried = costs.iter_mut().enumerate().skip(least).take(TRIED);
        tried.for_each(|(book, bits)| *bits = cost(lines, book));
    }
    costs
}

// The cheapest way there from the first band to the last, `change` being what
// it costs to go on in another book.
#[inline(always)]
fn cheapest(books: &mut [usize], change: u32, costs: impl Fn(usize) -> [u32; COUNT]) {
    let mut spent = [0u32; COUNT];
    let mut came_from = [[0usize; COUNT]; BANDS];
    for (band, came_from) in came_from[..books.len()].iter_mut().enumerate() {
        let (best, least) = lowest(&spent);
        let another = least + change;
        let books = costs(band).into_iter().enumerate();
        for ((spent, from), (book, bits)) in spent.iter_mut().zip(came_from).zip(books) {
            let is_kept = band > 0 && *spent <= another;
            *from = if is_kept { book } else { best };
            *spent = (if is_kept { *spent } else { another } + bits).min(NEVER);
        }
    }
    let (mut book, _) = lowest(&spent);
    for (chosen, from) in books.iter_mut().zip(&came_from).rev() {
        *chosen = book;
        book = from[book];
    }
}

fn lowest(spent: &[u32; COUNT]) -> (usize, u32) {
    let lowest = spent
        .iter()
        .copied()
        .enumerate()
        .min_by_key(|(_, bits)| *bits);
    lowest.unwrap_or_default()
}
