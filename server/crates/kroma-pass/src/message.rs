const CONTEXT: &[u8] = b"kroma-identity/1";

/// What a signature is made for: a pass, a server's request to the licence
/// service, its word on who may have its name certified, its answer to a relay's
/// challenge, a relay's part in the keys it talks to a server with, its word on
/// a visitor it brings there, or its traffic report. One made for a purpose
/// proves nothing for another.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Purpose {
    Pass,
    Plus,
    Name,
    Relay,
    Seal,
    Visit,
    Usage,
}

fn framed(part: &[u8]) -> Vec<u8> {
    let length = u32::try_from(part.len()).unwrap_or(u32::MAX);
    [&length.to_be_bytes(), part].concat()
}

pub(crate) fn message(purpose: Purpose, parts: &[&[u8]]) -> Vec<u8> {
    let name: &[u8] = match purpose {
        Purpose::Pass => b"pass",
        Purpose::Plus => b"plus",
        Purpose::Name => b"name",
        Purpose::Relay => b"relay",
        Purpose::Seal => b"seal",
        Purpose::Visit => b"visit",
        Purpose::Usage => b"usage",
    };
    [CONTEXT, name]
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
        let every = [
            Purpose::Pass,
            Purpose::Plus,
            Purpose::Name,
            Purpose::Relay,
            Purpose::Seal,
            Purpose::Visit,
            Purpose::Usage,
        ];
        let messages = every.map(|purpose| message(purpose, &[b"same"]));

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
