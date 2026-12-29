use super::is_intact;

/// `bytes`, then the check that makes them intact.
pub(crate) fn checked(mut bytes: Vec<u8>) -> Vec<u8> {
    let is_right = |check: &u16| is_intact(&[&bytes[..], &check.to_be_bytes()].concat());
    let check = (0..=u16::MAX).find(is_right).expect("a check");
    bytes.extend(check.to_be_bytes());
    bytes
}
