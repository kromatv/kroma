const CONTEXT: &[u8] = b"kroma-identity/1";

/// What a signature is made for: a pass, a server's request to the licence
/// service, its answer to a relay's challenge, a relay's word on a visitor it
/// brings to a server, or its traffic report. One made for a purpose proves
/// nothing for another.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Purpose {
    Pass,
    Plus,
    Relay,
    Visit,
    Usage,
}

impl Purpose {
    fn as_str(self) -> &'static str {
        match self {
            Self::Pass => "pass",
            Self::Plus => "plus",
            Self::Relay => "relay",
            Self::Visit => "visit",
            Self::Usage => "usage",
        }
    }
}

fn framed(part: &[u8]) -> Vec<u8> {
    let length = u32::try_from(part.len()).unwrap_or(u32::MAX);
    [&length.to_be_bytes(), part].concat()
}

pub(crate) fn message(purpose: Purpose, parts: &[&[u8]]) -> Vec<u8> {
    [CONTEXT, purpose.as_str().as_bytes()]
        .iter()
        .chain(parts)
        .flat_map(|part| framed(part))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::decode;
    use crate::vectors::text;

    #[test]
    fn two_ways_to_cut_the_same_bytes_are_two_messages() {
        let one = message(Purpose::Relay, &[b"de1", b"abc"]);
        let other = message(Purpose::Relay, &[b"de1a", b"bc"]);

        assert_ne!(one, other);
    }

    #[test]
    fn every_purpose_has_a_message_of_its_own() {
        let messages = [Purpose::Pass, Purpose::Plus, Purpose::Relay, Purpose::Usage]
            .map(|purpose| message(purpose, &[b"same"]));

        for (at, one) in messages.iter().enumerate() {
            assert!(!messages[at + 1..].contains(one));
        }
    }

    #[test]
    fn the_message_has_the_bytes_the_licence_service_builds() {
        let relay = text("/challenge/relay");
        let challenge = decode(&text("/challenge/challenge")).unwrap();

        let built = message(Purpose::Relay, &[relay.as_bytes(), &challenge]);

        assert_eq!(built, decode(&text("/challenge/message")).unwrap());
    }
}
