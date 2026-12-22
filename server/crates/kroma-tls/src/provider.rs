/// Install aws-lc-rs as the process-wide rustls provider, with the hybrid
/// post-quantum X25519MLKEM768 key exchange preferred and the classical groups
/// kept for clients that lack it. Both ring and aws-lc-rs are compiled in, so
/// rustls has no implicit default: this runs before the first TLS config is
/// built, inbound or outbound. Idempotent.
pub fn install_crypto_provider() {
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
}
