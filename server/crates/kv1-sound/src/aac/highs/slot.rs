/// How many bands the sound is set apart into.
pub(super) const BANDS: usize = 64;
/// How many slots a frame has, each of as many samples as there are bands.
pub(super) const SLOTS: usize = 32;

/// How strong each band is.
pub(super) type PerBand = [f32; BANDS];

/// What is heard in one slot: for each band, a point that turns with its sound.
#[derive(Clone)]
pub(super) struct Slot {
    pub(super) re: PerBand,
    pub(super) im: PerBand,
}

impl Slot {
    pub(super) const SILENT: Self = Self {
        re: [0.0; BANDS],
        im: [0.0; BANDS],
    };
}
