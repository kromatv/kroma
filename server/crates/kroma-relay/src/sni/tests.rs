use std::sync::Arc;

use rustls::pki_types::ServerName;
use rustls::{ClientConfig, ClientConnection, RootCertStore};

use super::*;

const HOST: &str = "abcdefghijklmnopqrst.example.net";

fn said_to(host: &str) -> Vec<u8> {
    let provider = rustls::crypto::aws_lc_rs::default_provider();
    let config = ClientConfig::builder_with_provider(Arc::new(provider))
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_root_certificates(RootCertStore::empty())
        .with_no_client_auth();
    let host = ServerName::try_from(host.to_owned()).unwrap();
    let mut client = ClientConnection::new(Arc::new(config), host).unwrap();
    let mut said = Vec::new();
    client.write_tls(&mut said).unwrap();
    said
}

#[tokio::test]
async fn the_host_is_read_and_every_byte_kept() {
    let said = said_to(HOST);
    let with_more = [&said[..], b"more"].concat();

    let opening = Opening::read(&mut &with_more[..]).await.unwrap();

    assert_eq!(opening.host.as_deref(), Some(HOST));
    assert_eq!(opening.first, with_more);
}

#[tokio::test]
async fn a_first_message_that_comes_byte_by_byte_is_read_the_same() {
    let said = said_to(HOST);
    let (mut visitor, mut relay) = tokio::io::duplex(1);
    let sent = said.clone();
    tokio::spawn(async move { tokio::io::AsyncWriteExt::write_all(&mut visitor, &sent).await });

    let opening = Opening::read(&mut relay).await.unwrap();

    assert_eq!(opening.host.as_deref(), Some(HOST));
    assert_eq!(opening.first, said);
}

#[tokio::test]
async fn a_visitor_who_asks_for_an_address_names_no_host() {
    let opening = Opening::read(&mut &said_to("127.0.0.1")[..]).await.unwrap();

    assert_eq!(opening.host, None);
}

#[tokio::test]
async fn a_message_cut_short_endless_or_not_tls_is_refused() {
    let said = said_to(HOST);
    let endless = [&[22, 3, 1, 0x40, 0, 1, 0, 0xff, 0xff][..], &[0; 20_000]].concat();

    for wrong in [&said[..said.len() - 1], &endless, b"GET / HTTP/1.1\r\n\r\n"] {
        assert!(Opening::read(&mut &wrong[..]).await.is_err());
    }
}

#[tokio::test]
async fn a_first_message_that_reaches_the_most_is_read_no_further() {
    let endless = [&[22, 3, 1, 0x40, 0, 1, 0, 0xff, 0xff][..], &[0; MOST - 9]].concat();

    let refused = Opening::read(&mut &endless[..]).await.unwrap_err();

    assert_eq!(refused.kind(), io::ErrorKind::InvalidData);
}

#[tokio::test]
async fn no_message_bent_out_of_shape_breaks_the_reader() {
    let said = said_to(HOST);
    let mut bent_at = [0; 2048];
    aws_lc_rs::rand::fill(&mut bent_at).unwrap();

    for bend in bent_at.chunks(4) {
        let mut said = said.clone();
        let at = usize::from(u16::from_be_bytes([bend[0], bend[1]])) % said.len();
        said[at] = bend[2];
        said.truncate(said.len() - usize::from(bend[3]) % 8);

        let _ = Opening::read(&mut &said[..]).await;
    }
}
