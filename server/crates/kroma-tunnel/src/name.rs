use std::fmt;

use kroma_pass::PublicKey;
use sha2::{Digest, Sha256};

const ALPHABET: &[u8; 32] = b"abcdefghijklmnopqrstuvwxyz234567";
const LETTERS: usize = 20;

/// The label a server has under a relay's zone, made from its public key. A
/// relay works it out from the key a server proves it holds, so no server can
/// ask for the name of another.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct ServerName(String);

impl ServerName {
    pub fn of(key: &PublicKey) -> Self {
        let digest = Sha256::digest(key.as_bytes());
        Self((0..LETTERS).map(|at| letter(&digest, at)).collect())
    }

    /// The server `host` names under `zone`, `None` when it names none.
    pub fn in_host(host: &str, zone: &str) -> Option<Self> {
        let host = host.trim_end_matches('.').to_ascii_lowercase();
        let label = host.strip_suffix(zone)?.strip_suffix('.')?;
        let spelled = |byte: u8| ALPHABET.contains(&byte);
        (label.len() == LETTERS && label.bytes().all(spelled)).then(|| Self(label.to_owned()))
    }

    /// The host name under `zone`.
    pub fn host(&self, zone: &str) -> String {
        format!("{}.{zone}", self.0)
    }
}

impl fmt::Display for ServerName {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

fn letter(digest: &[u8], at: usize) -> char {
    let bit = at * 5;
    let pair = u16::from_be_bytes([digest[bit / 8], digest[bit / 8 + 1]]);
    let five = (pair >> (11 - bit % 8)) & 31;
    ALPHABET[usize::from(five)].into()
}

#[cfg(test)]
mod tests {
    use super::*;
    use kroma_pass::Identity;

    const ZONE: &str = "example.net";

    fn name(seed: u8) -> ServerName {
        ServerName::of(&Identity::from_seed(&[seed; 32]).unwrap().public())
    }

    #[test]
    fn a_name_is_the_base32_of_the_keys_hash() {
        let key = Identity::from_seed(&[1; 32]).unwrap().public();
        let digest = Sha256::digest(key.as_bytes());
        let bits: String = digest.iter().map(|byte| format!("{byte:08b}")).collect();

        let spelled: String = (0..LETTERS)
            .map(|at| usize::from_str_radix(&bits[at * 5..at * 5 + 5], 2).unwrap())
            .map(|five| char::from(ALPHABET[five]))
            .collect();

        assert_eq!(name(1).to_string(), spelled);
        assert_ne!(name(1), name(2));
    }

    #[test]
    fn a_host_is_the_one_the_licence_service_publishes() {
        let shared: serde_json::Value =
            serde_json::from_str(include_str!("../../kroma-pass/vectors.json")).unwrap();
        let key: PublicKey = shared["server"]["public"].as_str().unwrap().parse().unwrap();

        assert_eq!(ServerName::of(&key).host("relay.test"), shared["name"]["host"]);
    }

    #[test]
    fn a_host_under_the_zone_names_a_server_whatever_its_case() {
        let host = name(1).host(ZONE);

        assert_eq!(ServerName::in_host(&host, ZONE), Some(name(1)));
        assert_eq!(
            ServerName::in_host(&format!("{}.", host.to_uppercase()), ZONE),
            Some(name(1))
        );
    }

    #[test]
    fn a_host_that_is_no_servers_name_names_none() {
        let label = name(1).to_string();

        for host in [
            ZONE.to_owned(),
            format!("www.{ZONE}"),
            format!("{label}{ZONE}"),
            format!("{label}.example.org"),
            format!("a.{label}.{ZONE}"),
            format!("{label}a.{ZONE}"),
            format!("{}1.{ZONE}", &label[1..]),
            String::new(),
        ] {
            assert_eq!(ServerName::in_host(&host, ZONE), None, "{host}");
        }
    }
}
