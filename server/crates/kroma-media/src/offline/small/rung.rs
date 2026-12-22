const MOST_OVER_AVERAGE: u64 = 2;

/// How the picture is encoded: the box it is fitted in and the encoder's
/// preset, from the best a server may manage to the least worth keeping.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Rung {
    pub name: &'static str,
    pub width: u32,
    pub height: u32,
    pub preset: u32,
    /// What a second of film weighs, on average.
    pub bytes_per_second: u64,
}

pub(super) const LADDER: [Rung; 4] = [
    Rung {
        name: "720p8",
        width: 1280,
        height: 720,
        preset: 8,
        bytes_per_second: 146_000,
    },
    Rung {
        name: "720p10",
        width: 1280,
        height: 720,
        preset: 10,
        bytes_per_second: 146_000,
    },
    Rung {
        name: "480p8",
        width: 854,
        height: 480,
        preset: 8,
        bytes_per_second: 87_000,
    },
    Rung {
        name: "480p10",
        width: 854,
        height: 480,
        preset: 10,
        bytes_per_second: 87_000,
    },
];

impl Rung {
    pub(super) fn named(name: &str) -> Option<Self> {
        LADDER.into_iter().find(|rung| rung.name == name)
    }

    /// The most a second of a grainy or busy film may weigh, `room` being what it
    /// may to save anything.
    pub(super) fn heaviest(self, room: u64) -> u64 {
        room.min(self.bytes_per_second * MOST_OVER_AVERAGE)
    }

    pub(super) fn scale(self) -> String {
        format!(
            "scale='min({},iw)':'min({},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
            self.width, self.height
        )
    }
}
