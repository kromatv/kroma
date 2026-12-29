use super::book::{Book, FURTHER, HIGH, LOW};
use super::tables::{
    BENDS, BETWEEN, ECHO, ECHO_TABLE, GAINS, KINDS, LONGER, LOUDER, ONE_OF_4, ONE_OF_6, ONE_OF_8,
    PERIODS, QUIET_KINDS, WEAKER,
};
use crate::opus::range::Packed;

/// Half of the steps a table of changes has.
const MOST: i32 = 4;

/// What makes the sound of a frame.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Kind(usize);

impl Kind {
    /// Whether it repeats itself as a voice does.
    pub(super) fn has_voice(self) -> bool {
        self.0 >= 4
    }

    pub(super) fn place(self) -> usize {
        self.0
    }
}

/// What a frame is told beside.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Beside {
    /// The frame before it.
    Last,
    Nothing,
    /// Nothing, but what is before it was heard.
    NothingHeard,
}

impl Beside {
    /// What `frame` of a packet is told beside, where the one before it was
    /// heard or not.
    pub(super) fn of(frame: usize, is_after_one: bool) -> Self {
        match frame {
            0 => Self::Nothing,
            _ if is_after_one => Self::Last,
            _ => Self::NothingHeard,
        }
    }
}

/// How a frame of a channel is told.
#[derive(Clone, Copy)]
pub(super) struct Telling {
    /// In thousands of samples a second: 8, 12 or 16.
    pub(super) rate: usize,
    /// How many parts of 5 ms it has, 2 or 4.
    pub(super) parts: usize,
    pub(super) is_quiet: bool,
    pub(super) beside: Beside,
}

impl Telling {
    pub(super) fn book(&self) -> &'static Book {
        if self.rate == 16 { &HIGH } else { &LOW }
    }
}

/// What a frame says of its sound, but for the pulses that make it.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Frame {
    pub(super) kind: Kind,
    pub(super) louder: [i32; 4],
    pub(super) outline: usize,
    pub(super) changes: [i32; 16],
    /// How many quarters of the way from the last outline to its own the one of
    /// its first half is.
    pub(super) between: i32,
    pub(super) echo: Option<Echo>,
    pub(super) seed: i32,
}

/// How a frame repeats what was before.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Echo {
    /// How long a period is, in samples above the shortest.
    pub(super) period: i32,
    pub(super) bend: usize,
    pub(super) table: usize,
    pub(super) echoes: [usize; 4],
    pub(super) weaker: usize,
}

impl Frame {
    /// `last` is the period of the last frame read, if that had one.
    pub(super) fn read(packed: &mut Packed, telling: &Telling, last: &mut Option<i32>) -> Self {
        let kind = match telling.is_quiet {
            true => packed.one_of(&QUIET_KINDS, 8),
            false => packed.one_of(&KINDS, 8) + 2,
        };
        let kind = Kind(kind);
        let louder = louder(packed, telling, kind);
        let book = telling.book();
        let outline = packed.one_of(&book.which[usize::from(kind.has_voice())], 8);
        let changes = changes(packed, book, outline);
        let between = match telling.parts {
            4 => packed.one_of(&BETWEEN, 8) as i32,
            _ => 4,
        };
        let echo = kind.has_voice().then(|| Echo::read(packed, telling, *last));
        *last = echo.as_ref().map(|echo| echo.period);
        Self {
            kind,
            louder,
            outline,
            changes,
            between,
            echo,
            seed: packed.one_of(&ONE_OF_4, 8) as i32,
        }
    }
}

fn louder(packed: &mut Packed, telling: &Telling, kind: Kind) -> [i32; 4] {
    let mut louder = [0; 4];
    louder[0] = match telling.beside {
        Beside::Last => packed.one_of(&LOUDER, 8),
        _ => packed.one_of(&GAINS[kind.0 / 2], 8) << 3 | packed.one_of(&ONE_OF_8, 8),
    } as i32;
    for louder in &mut louder[1..telling.parts] {
        *louder = packed.one_of(&LOUDER, 8) as i32;
    }
    louder
}

fn changes(packed: &mut Packed, book: &Book, outline: usize) -> [i32; 16] {
    let mut changes = [0; 16];
    for (at, choice) in book.choices[outline].iter().enumerate() {
        for (change, choice) in changes[2 * at..].iter_mut().zip([choice >> 1, choice >> 5]) {
            let table = &book.changes[usize::from(choice & 7)];
            let step = packed.one_of(table, 8) as i32 - MOST;
            *change = match step.abs() {
                MOST => step + step.signum() * packed.one_of(&FURTHER, 8) as i32,
                _ => step,
            };
        }
    }
    changes
}

fn period(packed: &mut Packed, rate: usize) -> i32 {
    let low: &[u8] = match rate {
        16 => &ONE_OF_8,
        12 => &ONE_OF_6,
        _ => &ONE_OF_4,
    };
    let high = packed.one_of(&PERIODS, 8) * rate / 2;
    (high + packed.one_of(low, 8)) as i32
}

impl Echo {
    fn read(packed: &mut Packed, telling: &Telling, last: Option<i32>) -> Self {
        let last = last.filter(|_| telling.beside == Beside::Last);
        let longer = last.map_or(0, |_| packed.one_of(&LONGER, 8) as i32);
        let period = match (last, longer) {
            (Some(last), 1..) => last + longer - 9,
            _ => period(packed, telling.rate),
        };
        let bends = BENDS[usize::from(telling.rate > 8)][telling.parts / 4];
        let bend = packed.one_of(bends, 8);
        let table = packed.one_of(&ECHO_TABLE, 8);
        let mut echoes = [0; 4];
        for echo in &mut echoes[..telling.parts] {
            *echo = packed.one_of(ECHO[table], 8);
        }
        let weaker = match telling.beside {
            Beside::Nothing => packed.one_of(&WEAKER, 8),
            _ => 0,
        };
        Self {
            period,
            bend,
            table,
            echoes,
            weaker,
        }
    }
}

#[cfg(test)]
mod tests;
