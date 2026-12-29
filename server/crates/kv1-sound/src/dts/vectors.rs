use super::BANDS;

const IN_A_PREDICTION: usize = 4;

/// How much of each of the last four samples of a band its next one holds, the
/// last first.
pub(super) fn prediction(index: usize) -> [f32; IN_A_PREDICTION] {
    static ALL: &[u8; 4096 * 2 * IN_A_PREDICTION] = include_bytes!("predictions.bin");
    const ONE: f32 = 8192.0;
    std::array::from_fn(|at| {
        let first = 2 * (index * IN_A_PREDICTION + at);
        f32::from(i16::from_le_bytes([ALL[first], ALL[first + 1]])) / ONE
    })
}

/// The samples of a high band whose shape is one of a thousand.
pub(super) fn shape(index: usize) -> impl Iterator<Item = f32> {
    static ALL: &[u8; 1024 * BANDS] = include_bytes!("shapes.bin");
    const ONE: f32 = 16.0;
    let shape = &ALL[index * BANDS..][..BANDS];
    shape.iter().map(|sample| f32::from(*sample as i8) / ONE)
}
