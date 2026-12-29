use rustls::crypto::aws_lc_rs::{default_provider, kx_group};
use rustls::crypto::{CryptoProvider, SupportedKxGroup};

/// Install aws-lc-rs as the process-wide rustls provider, with the hybrid
/// post-quantum X25519MLKEM768 key exchange preferred and the classical groups
/// kept for servers that lack it. Both ring and aws-lc-rs are compiled in, so
/// rustls has no implicit default: this runs before the first TLS config is
/// built, inbound or outbound. Idempotent.
pub fn install_crypto_provider() {
    let _ = offering(&[
        kx_group::X25519MLKEM768,
        kx_group::X25519,
        kx_group::SECP256R1,
        kx_group::SECP384R1,
    ])
    .install_default();
}

pub(crate) fn listening_provider() -> CryptoProvider {
    offering(&[
        kx_group::X25519MLKEM768,
        kx_group::X25519,
        kx_group::SECP256R1,
    ])
}

fn offering(groups: &[&'static dyn SupportedKxGroup]) -> CryptoProvider {
    CryptoProvider {
        kx_groups: groups.to_vec(),
        ..default_provider()
    }
}

#[cfg(test)]
mod tests {
    use rustls::HandshakeKind;
    use rustls::crypto::SupportedKxGroup;
    use rustls::crypto::aws_lc_rs::kx_group;

    use crate::shown::Side;
    use crate::testing::{own_certificate, went_with};

    #[test]
    fn a_client_with_no_post_quantum_group_is_not_asked_to_start_again() {
        let folder = kroma_testing::temp_dir("tls-one-trip");
        let shown = own_certificate(folder.path());
        let classical: [&dyn SupportedKxGroup; 3] =
            [kx_group::X25519, kx_group::SECP256R1, kx_group::SECP384R1];

        let went = went_with(shown.config(Side::Internet).unwrap(), &classical);

        assert_eq!(went, Some(HandshakeKind::Full));
    }
}
