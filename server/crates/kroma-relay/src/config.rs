use std::net::SocketAddr;
use std::path::PathBuf;

use anyhow::{Context, Result};
use kroma_pass::PublicKey;

use crate::beside::Beside;

const LISTEN: &str = "0.0.0.0:443";
const KEY_FILE: &str = "/var/lib/kroma-relay/key";
const MOST: usize = 20_000;
const MOST_EACH: usize = 512;
const MOST_VISITORS: usize = 2_000;
const MOST_EACH_VISITOR: usize = 256;

/// How a relay is set up, from its environment.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    /// `KROMA_RELAY_LISTEN`: where servers and visitors connect.
    pub listen: SocketAddr,
    /// `KROMA_RELAY_NAME`: the name servers know this relay by.
    pub name: String,
    /// `KROMA_RELAY_ZONE`: the domain the servers' names are under.
    pub zone: String,
    /// `KROMA_RELAY_ISSUERS`: the public keys passes are accepted from,
    /// separated by commas.
    pub issuers: Vec<PublicKey>,
    /// `KROMA_RELAY_KEY_FILE`: where this relay's own key is, made when it is
    /// not there.
    pub key_file: PathBuf,
    /// `KROMA_RELAY_REPORTS`: where the traffic of each licence is reported,
    /// nowhere when it is not set.
    pub reports: Option<String>,
    /// `KROMA_RELAY_BESIDE`: the web servers that share this port, separated by
    /// commas, none when it is not set.
    pub beside: Vec<Beside>,
    /// `KROMA_RELAY_MOST`: how many visitors at once.
    pub most: usize,
    /// `KROMA_RELAY_MOST_EACH`: how many of them from one address.
    pub most_each: usize,
    /// `KROMA_RELAY_MOST_VISITORS`: how many of them to one server.
    pub most_visitors: usize,
    /// `KROMA_RELAY_MOST_EACH_VISITOR`: how many of one server's from one address.
    pub most_each_visitor: usize,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        Self::read(|name| std::env::var(name).ok())
    }

    fn read(given: impl Fn(&str) -> Option<String>) -> Result<Self> {
        let set = |name: &str| given(name).filter(|value| !value.is_empty());
        let needed = |name: &str| set(name).with_context(|| format!("{name} is not set"));
        let or = |name: &str, usual: &str| set(name).unwrap_or_else(|| usual.to_owned());
        let number = |name: &str, usual| {
            set(name).map_or(Ok(usual), |value| {
                value
                    .parse()
                    .with_context(|| format!("{name} is not a number"))
            })
        };
        Ok(Self {
            listen: or("KROMA_RELAY_LISTEN", LISTEN)
                .parse()
                .context("KROMA_RELAY_LISTEN is not an address and a port")?,
            name: needed("KROMA_RELAY_NAME")?,
            zone: needed("KROMA_RELAY_ZONE")?.to_ascii_lowercase(),
            issuers: issuers(&needed("KROMA_RELAY_ISSUERS")?)?,
            key_file: or("KROMA_RELAY_KEY_FILE", KEY_FILE).into(),
            reports: set("KROMA_RELAY_REPORTS"),
            beside: beside(&or("KROMA_RELAY_BESIDE", ""))?,
            most: number("KROMA_RELAY_MOST", MOST)?,
            most_each: number("KROMA_RELAY_MOST_EACH", MOST_EACH)?,
            most_visitors: number("KROMA_RELAY_MOST_VISITORS", MOST_VISITORS)?,
            most_each_visitor: number("KROMA_RELAY_MOST_EACH_VISITOR", MOST_EACH_VISITOR)?,
        })
    }
}

fn issuers(keys: &str) -> Result<Vec<PublicKey>> {
    keys.split(',')
        .map(|key| key.trim().parse())
        .collect::<Result<_>>()
        .context("KROMA_RELAY_ISSUERS has a key that is not one")
}

fn beside(servers: &str) -> Result<Vec<Beside>> {
    servers
        .split(',')
        .filter(|server| !server.trim().is_empty())
        .map(str::parse)
        .collect::<Result<_>>()
        .context("KROMA_RELAY_BESIDE has a web server that is not one")
}

#[cfg(test)]
impl Config {
    pub(crate) fn of_a_test() -> Self {
        Self {
            listen: LISTEN.parse().unwrap(),
            name: "eu1.example.net".into(),
            zone: "example.net".into(),
            issuers: vec![],
            key_file: KEY_FILE.into(),
            reports: None,
            beside: vec![],
            most: MOST,
            most_each: MOST_EACH,
            most_visitors: MOST_VISITORS,
            most_each_visitor: MOST_EACH_VISITOR,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use kroma_pass::Identity;

    fn key(seed: u8) -> PublicKey {
        Identity::from_seed(&[seed; 32]).unwrap().public()
    }

    fn read(set: &[(&str, &str)]) -> Result<Config> {
        let least = [
            ("KROMA_RELAY_NAME", "eu1.example.net".to_owned()),
            ("KROMA_RELAY_ZONE", "Example.net".to_owned()),
            ("KROMA_RELAY_ISSUERS", format!("{}, {}", key(1), key(2))),
        ];
        Config::read(|name| {
            let given = set.iter().find(|(known, _)| *known == name);
            given.map(|(_, value)| (*value).to_owned()).or_else(|| {
                let usual = least.iter().find(|(known, _)| *known == name)?;
                Some(usual.1.clone())
            })
        })
    }

    #[test]
    fn a_name_a_zone_and_the_keys_of_the_licence_service_are_enough() {
        let config = read(&[]).unwrap();

        assert_eq!(config.listen, LISTEN.parse().unwrap());
        assert_eq!(config.zone, "example.net");
        assert_eq!(config.issuers, [key(1), key(2)]);
        assert_eq!(config.key_file, PathBuf::from(KEY_FILE));
        assert_eq!(config.reports, None);
        assert_eq!(config.beside, []);
        assert_eq!((config.most, config.most_each), (MOST, MOST_EACH));
        assert_eq!(config.most_visitors, MOST_VISITORS);
        assert_eq!(config.most_each_visitor, MOST_EACH_VISITOR);
    }

    #[test]
    fn everything_else_can_be_set() {
        let config = read(&[
            ("KROMA_RELAY_LISTEN", "127.0.0.1:8443"),
            ("KROMA_RELAY_REPORTS", "https://plus.example.net/usage"),
            (
                "KROMA_RELAY_BESIDE",
                "demo.example.org=127.0.0.1:8443, www.example.org=[::1]:8444,",
            ),
            ("KROMA_RELAY_MOST", "50"),
            ("KROMA_RELAY_MOST_EACH", "5"),
            ("KROMA_RELAY_MOST_VISITORS", "7"),
            ("KROMA_RELAY_MOST_EACH_VISITOR", "3"),
        ])
        .unwrap();

        assert_eq!(config.listen.port(), 8443);
        assert_eq!(
            config.reports.as_deref(),
            Some("https://plus.example.net/usage")
        );
        assert_eq!(
            config.beside,
            [
                "demo.example.org=127.0.0.1:8443".parse().unwrap(),
                "www.example.org=[::1]:8444".parse().unwrap(),
            ]
        );
        assert_eq!((config.most, config.most_each), (50, 5));
        assert_eq!((config.most_visitors, config.most_each_visitor), (7, 3));
    }

    #[test]
    fn an_empty_value_counts_as_not_set() {
        let config = read(&[("KROMA_RELAY_LISTEN", ""), ("KROMA_RELAY_REPORTS", "")]).unwrap();

        assert_eq!(config.listen, LISTEN.parse().unwrap());
        assert_eq!(config.reports, None);
    }

    #[test]
    fn a_value_that_makes_no_sense_is_named() {
        for (name, value) in [
            ("KROMA_RELAY_LISTEN", "here"),
            ("KROMA_RELAY_ISSUERS", "abc"),
            ("KROMA_RELAY_BESIDE", "demo.example.org"),
            ("KROMA_RELAY_MOST", "many"),
        ] {
            let told = read(&[(name, value)]).unwrap_err().to_string();

            assert!(told.contains(name), "{told}");
        }
        let missing = Config::read(|_| None).unwrap_err().to_string();
        assert!(missing.contains("KROMA_RELAY_NAME"), "{missing}");
    }
}
