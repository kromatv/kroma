/// `fields`, each a value and how many bits it takes, one after the other.
pub(crate) fn written(fields: &[(u32, u32)]) -> Vec<u8> {
    let bits: Vec<bool> = fields
        .iter()
        .flat_map(|(value, width)| (0..*width).rev().map(move |bit| value >> bit & 1 == 1))
        .collect();
    let byte = |bits: &[bool]| {
        let set = bits.iter().enumerate().filter(|(_, bit)| **bit);
        set.map(|(at, _)| 0x80 >> at).sum()
    };
    bits.chunks(8).map(byte).collect()
}
