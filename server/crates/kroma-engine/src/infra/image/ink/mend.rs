use super::parts::Part;
use super::Tone;

const PLAIN: f32 = 0.06;
const PALE: f32 = 0.3;
const VIVID: f32 = 0.45;
const HALF: f32 = 0.5;
const MOST: f32 = 0.6;
const ALL_ROUND: f32 = 0.75;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Mend {
    None,
    Turn,
    Tint,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Stand {
    Lost,
    Within,
    Open,
    Held,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Turning {
    EachLost,
    Together,
    LostAllRound,
    Never,
}

struct Whole {
    faint: bool,
    dull: bool,
    turning: Turning,
    tints_vivid: bool,
}

struct Stood {
    part: Part,
    stand: Stand,
}

impl Stood {
    fn of(part: Part, tone: &Tone, faint: bool) -> Self {
        let stand = if faint && part.is_swallowed(HALF) {
            Stand::Lost
        } else if !part.has_edge() {
            Stand::Held
        } else if part.is_swallowed(tone.most) {
            match part.is_beside_the_page(tone.beside) {
                true => Stand::Lost,
                false => Stand::Within,
            }
        } else if part.is_beside_the_page(HALF) {
            Stand::Open
        } else {
            Stand::Held
        };
        Self { part, stand }
    }

    fn is_lost(&self) -> bool {
        self.stand == Stand::Lost
    }

    fn is_bare(&self) -> bool {
        matches!(self.stand, Stand::Lost | Stand::Open)
    }

    fn is_plain(&self) -> bool {
        !self.part.has_colour(PLAIN)
    }

    fn is_lost_and_plain(&self) -> bool {
        self.is_lost() && self.is_plain()
    }

    fn is_soft(&self) -> bool {
        self.is_bare() && self.part.is_pale() && !self.part.has_colour(VIVID)
    }

    fn is_vivid(&self) -> bool {
        self.part.is_pale() && self.part.has_colour(VIVID)
    }

    fn turns(&self, turning: Turning) -> bool {
        self.is_plain()
            && match turning {
                Turning::EachLost => self.is_lost(),
                Turning::Together => self.is_lost() || self.is_soft(),
                Turning::LostAllRound => self.is_lost() && self.part.is_swallowed(ALL_ROUND),
                Turning::Never => false,
            }
    }

    fn tints(&self, whole: &Whole) -> bool {
        match whole.dull {
            true if self.is_vivid() => whole.tints_vivid,
            true => self.is_bare(),
            false => self.is_lost() && !self.is_plain() && !self.part.has_colour(PALE),
        }
    }

    fn mend(&self, whole: &Whole) -> Mend {
        if self.turns(whole.turning) {
            Mend::Turn
        } else if self.tints(whole) || whole.faint && self.part.coloured {
            Mend::Tint
        } else {
            Mend::None
        }
    }
}

impl Whole {
    fn of(stood: &[Stood], tone: &Tone, faint: bool) -> Self {
        let bare = |of: fn(&Part) -> f32| -> f32 {
            let bare = stood.iter().filter(|stood| stood.is_bare());
            bare.map(|stood| of(&stood.part)).sum()
        };
        let (weak, solid) = (bare(|part| part.weak), bare(|part| part.solid));
        let dull = tone.dull.is_some_and(|share| weak >= share * solid);
        let vivid = ink(stood, Stood::is_vivid);
        Self {
            faint,
            dull,
            turning: match tone.dull {
                None => Turning::EachLost,
                Some(_) => Turning::of(stood, dull),
            },
            tints_vivid: ink(stood, |one| one.is_vivid() && one.is_bare()) >= MOST * vivid,
        }
    }
}

impl Turning {
    fn of(stood: &[Stood], dull: bool) -> Self {
        let lost = ink(stood, Stood::is_lost_and_plain);
        let alike = ink(stood, |one| one.is_lost_and_plain() || one.is_soft());
        if lost >= MOST * alike {
            Self::Together
        } else if dull {
            Self::Never
        } else {
            Self::LostAllRound
        }
    }
}

fn ink(stood: &[Stood], which: impl Fn(&Stood) -> bool) -> f32 {
    let those = stood.iter().filter(|one| which(one));
    those.map(|one| one.part.ink).sum()
}

fn settled(mut stood: Vec<Stood>) -> Vec<Stood> {
    let soft = ink(&stood, Stood::is_soft);
    let within = ink(&stood, |one| one.stand == Stand::Within);
    let stand = if soft >= MOST * (soft + within) {
        Stand::Lost
    } else {
        Stand::Held
    };
    for one in stood.iter_mut().filter(|one| one.stand == Stand::Within) {
        one.stand = stand;
    }
    stood
}

pub(super) fn mends(parts: Vec<Part>, tone: &Tone, faint: bool) -> Vec<Mend> {
    let stand = |part| Stood::of(part, tone, faint);
    let stood = settled(parts.into_iter().map(stand).collect());
    let whole = Whole::of(&stood, tone, faint);
    stood.iter().map(|one| one.mend(&whole)).collect()
}
