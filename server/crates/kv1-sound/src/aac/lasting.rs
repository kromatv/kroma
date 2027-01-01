use crate::bits::Bits;

const LINES: u32 = super::LINES as u32;

/// How many samples a block lasts for a file that counts `rate` of them in a second, where
/// its decoder is given `config`. HE-AAC holds half as many as are heard, and a file may say
/// either rate.
pub fn lasting(config: &[u8], rate: u32) -> u32 {
    let is_halved = held(config).is_some_and(|held| 2 * held == rate);
    if is_halved { 2 * LINES } else { LINES }
}

// How many samples of each channel the blocks hold in a second.
fn held(config: &[u8]) -> Option<u32> {
    const KIND: usize = 5;
    const TOLD_IN_FULL: u32 = 15;
    const RATES: [u32; 13] = [
        96_000, 88_200, 64_000, 48_000, 44_100, 32_000, 24_000, 22_050, 16_000, 12_000, 11_025,
        8000, 7350,
    ];
    let mut told = Bits::at(config, 0);
    told.skip(KIND);
    match told.take(4) {
        TOLD_IN_FULL => Some(told.take(24)),
        number => RATES.get(number as usize).copied(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const AT_24_000: [u8; 2] = [0x13, 0x10];
    const AT_48_000: [u8; 2] = [0x11, 0x90];

    #[test]
    fn a_block_lasts_twice_as_long_in_a_file_that_counts_the_high_notes_too() {
        let halved_in_full = [0x17, 0x80, 0x2E, 0xE0, 0x10];

        assert_eq!(lasting(&AT_24_000, 48_000), 2048);
        assert_eq!(lasting(&halved_in_full, 48_000), 2048);
    }

    #[test]
    fn a_block_lasts_1024_samples_of_its_own_rate_and_where_nothing_says_more() {
        let unknown = [0x16, 0x90];

        let each = [
            lasting(&AT_24_000, 24_000),
            lasting(&AT_48_000, 48_000),
            lasting(&AT_48_000, 44_100),
            lasting(&unknown, 48_000),
        ];

        assert_eq!(each, [1024; 4]);
    }
}
