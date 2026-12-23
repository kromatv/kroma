use anyhow::Result;

use crate::{decode, encode, xwing, SealKey};

/// What a key is agreed for. A key agreed for one channel opens nothing on
/// another.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Channel {
    Push,
}

impl Channel {
    pub(crate) fn as_str(self) -> &'static str {
        match self {
            Channel::Push => "push",
        }
    }
}

/// The server's half: the key to seal with, and the ciphertext the client
/// reaches the same key from.
pub struct Agreement {
    pub key: SealKey,
    pub ciphertext: String,
}

/// Answers a client's offer, its X-Wing public key in base64url.
pub fn agree(offer: &str, channel: Channel) -> Result<Agreement> {
    let (ciphertext, secret) = xwing::answer(&decode(offer)?)?;
    Ok(Agreement {
        key: SealKey::derive(&secret, channel)?,
        ciphertext: encode(ciphertext),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::Client;
    use crate::vectors::vectors;

    #[test]
    fn both_ends_reach_the_same_key() {
        let client = Client::default();

        let agreed = agree(&client.offer(), Channel::Push).unwrap();

        assert_eq!(client.accept(&agreed.ciphertext), agreed.key);
    }

    #[test]
    fn two_answers_to_one_offer_are_two_keys() {
        let offer = Client::default().offer();

        let first = agree(&offer, Channel::Push).unwrap();
        let second = agree(&offer, Channel::Push).unwrap();

        assert_ne!(first.key, second.key);
        assert_ne!(first.ciphertext, second.ciphertext);
    }

    #[test]
    fn the_published_x_wing_secret_derives_the_clients_key() {
        let secret = decode(&vectors("/sharedSecret")).unwrap();

        let key = SealKey::derive(&secret, Channel::Push).unwrap();

        let expected = [
            decode(&vectors("/key/key")).unwrap(),
            decode(&vectors("/key/id")).unwrap(),
        ];
        assert_eq!(key.to_stored(), encode(expected.concat()));
    }

    #[test]
    fn a_clients_real_offer_is_answered() {
        let agreed = agree(&vectors("/publicKey"), Channel::Push).unwrap();

        assert_eq!(agreed.ciphertext.len(), vectors("/ciphertext").len());
    }

    #[test]
    fn an_offer_that_is_no_x_wing_key_is_refused() {
        let offer = Client::default().offer();
        let low_order_point = [decode(&offer).unwrap()[..1184].to_vec(), vec![0; 32]];
        let not_ml_kem = [vec![0xff; 1184], vec![9; 32]];

        for refused in [
            String::new(),
            "not base64!".into(),
            offer[..offer.len() - 4].to_string(),
            format!("{offer}AAAA"),
            encode(low_order_point.concat()),
            encode(not_ml_kem.concat()),
        ] {
            assert!(agree(&refused, Channel::Push).is_err(), "{refused:.12}");
        }
    }
}
