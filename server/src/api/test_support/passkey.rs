//! A passkey held in software, answering a registration and a sign-in the way
//! a browser's authenticator does.

use openssl::bn::{BigNum, BigNumContext};
use openssl::ec::{EcGroup, EcKey};
use openssl::hash::MessageDigest;
use openssl::nid::Nid;
use openssl::pkey::{PKey, Private};
use openssl::sha::sha256;
use openssl::sign::Signer;
use serde_json::{json, Value};

const PRESENT_AND_VERIFIED: u8 = 0x05;
const CARRIES_A_CREDENTIAL: u8 = 0x40;

/// The page a passkey is used on.
pub const PASSKEY_ORIGIN: &str = "https://kroma.example";
const PASSKEY_HOST: &str = "kroma.example";

pub struct SoftPasskey {
    key: EcKey<Private>,
    credential_id: [u8; 16],
    user_handle: Value,
}

fn base64url(bytes: &[u8]) -> String {
    openssl::base64::encode_block(bytes)
        .replace('+', "-")
        .replace('/', "_")
        .replace(['=', '\n'], "")
}

fn client_data(kind: &str, options: &Value) -> Vec<u8> {
    json!({
        "type": kind,
        "challenge": options["publicKey"]["challenge"],
        "origin": PASSKEY_ORIGIN,
        "crossOrigin": false,
    })
    .to_string()
    .into_bytes()
}

fn authenticator_data(flags: u8, uses: u32) -> Vec<u8> {
    let mut data = sha256(PASSKEY_HOST.as_bytes()).to_vec();
    data.push(flags);
    data.extend(uses.to_be_bytes());
    data
}

impl SoftPasskey {
    /// A fresh key for the account the registration `options` name.
    pub fn for_account(options: &Value) -> Self {
        let group = EcGroup::from_curve_name(Nid::X9_62_PRIME256V1).unwrap();
        let mut credential_id = [0; 16];
        openssl::rand::rand_bytes(&mut credential_id).unwrap();
        Self {
            key: EcKey::generate(&group).unwrap(),
            credential_id,
            user_handle: options["publicKey"]["user"]["id"].clone(),
        }
    }

    /// The credential a browser posts to finish a registration.
    pub fn attest(&self, options: &Value) -> Value {
        let mut data = authenticator_data(PRESENT_AND_VERIFIED | CARRIES_A_CREDENTIAL, 0);
        data.extend([0; 16]);
        data.extend((self.credential_id.len() as u16).to_be_bytes());
        data.extend(self.credential_id);
        data.extend(self.cose_key());
        let mut attestation = b"\xa3\x63fmt\x64none\x67attStmt\xa0\x68authData\x58".to_vec();
        attestation.push(u8::try_from(data.len()).unwrap());
        attestation.extend(data);
        self.credential(json!({
            "attestationObject": base64url(&attestation),
            "clientDataJSON": base64url(&client_data("webauthn.create", options)),
        }))
    }

    /// The credential a browser posts to finish a sign-in.
    pub fn assert(&self, options: &Value) -> Value {
        let data = authenticator_data(PRESENT_AND_VERIFIED, 1);
        let client = client_data("webauthn.get", options);
        let key = PKey::from_ec_key(self.key.clone()).unwrap();
        let mut signer = Signer::new(MessageDigest::sha256(), &key).unwrap();
        signer.update(&data).unwrap();
        signer.update(&sha256(&client)).unwrap();
        self.credential(json!({
            "authenticatorData": base64url(&data),
            "clientDataJSON": base64url(&client),
            "signature": base64url(&signer.sign_to_vec().unwrap()),
            "userHandle": self.user_handle,
        }))
    }

    fn credential(&self, response: Value) -> Value {
        let id = base64url(&self.credential_id);
        json!({ "id": id, "rawId": id, "type": "public-key", "response": response })
    }

    fn cose_key(&self) -> Vec<u8> {
        let mut context = BigNumContext::new().unwrap();
        let (mut x, mut y) = (BigNum::new().unwrap(), BigNum::new().unwrap());
        self.key
            .public_key()
            .affine_coordinates(self.key.group(), &mut x, &mut y, &mut context)
            .unwrap();
        let mut cose = b"\xa5\x01\x02\x03\x26\x20\x01\x21\x58\x20".to_vec();
        cose.extend(x.to_vec_padded(32).unwrap());
        cose.extend(b"\x22\x58\x20");
        cose.extend(y.to_vec_padded(32).unwrap());
        cose
    }
}
