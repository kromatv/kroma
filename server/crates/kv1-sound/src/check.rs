const POLYNOMIAL: u16 = 0x8005;

// What each byte does to the check, alone and with one to three after it.
static AFTER: [[u16; 256]; 4] = after();

const fn after() -> [[u16; 256]; 4] {
    let mut tables = [[0u16; 256]; 4];
    let mut at = 0;
    while at < 4 * 256 {
        let (later, byte) = (at / 256, at % 256);
        tables[later][byte] = match later {
            0 => alone(byte as u16),
            _ => {
                let before = tables[later - 1][byte];
                before << 8 ^ tables[0][(before >> 8) as usize]
            }
        };
        at += 1;
    }
    tables
}

const fn alone(byte: u16) -> u16 {
    let mut check = byte << 8;
    let mut bit = 0;
    while bit < 8 {
        let out = check >> 15;
        check = (check << 1) ^ (out * POLYNOMIAL);
        bit += 1;
    }
    check
}

/// Whether nothing of `bytes` was damaged: the last two make the check of all of
/// them come to zero. Dolby and FLAC frames are checked alike.
pub(crate) fn is_intact(bytes: &[u8]) -> bool {
    check(bytes) == 0
}

/// What two bytes after `bytes` have to be for them to be intact.
pub(crate) fn check(bytes: &[u8]) -> u16 {
    let (words, rest) = bytes.as_chunks::<4>();
    let check = words.iter().fold(0u16, |check, [a, b, c, d]| {
        let [high, low] = check.to_be_bytes();
        AFTER[3][usize::from(a ^ high)]
            ^ AFTER[2][usize::from(b ^ low)]
            ^ AFTER[1][usize::from(*c)]
            ^ AFTER[0][usize::from(*d)]
    });
    rest.iter().fold(check, |check, byte| {
        let [high, low] = check.to_be_bytes();
        u16::from_be_bytes([low, 0]) ^ AFTER[0][usize::from(byte ^ high)]
    })
}

#[cfg(test)]
pub(crate) mod testing;
#[cfg(test)]
mod tests;
