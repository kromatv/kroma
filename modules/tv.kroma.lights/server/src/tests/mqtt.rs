use std::io::{self, Cursor, Read, Write};
#[cfg(not(target_family = "wasm"))]
use std::net::TcpListener;

use serde_json::json;

use super::viewing;
use crate::mqtt::{self, Broker};
use crate::relay::{self, Destinations, Message};

struct Wire {
    heard: Cursor<Vec<u8>>,
    said: Vec<u8>,
}

impl Wire {
    fn answering(answer: &[u8]) -> Self {
        Self {
            heard: Cursor::new(answer.to_vec()),
            said: Vec::new(),
        }
    }
}

impl Read for Wire {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.heard.read(buf)
    }
}

impl Write for Wire {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.said.write(buf)
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

const ACCEPTED: [u8; 4] = [0x20, 0x02, 0x00, 0x00];
const BAD_PASSWORD: [u8; 4] = [0x20, 0x02, 0x00, 0x05];

fn broker() -> Broker {
    Broker::at("mqtt://broker.lan")
        .unwrap()
        .signed_in(Some("kroma"), Some("secret"))
}

fn connect_packet() -> Vec<u8> {
    let mut packet = vec![0x10, 27, 0, 4, b'M', b'Q', b'T', b'T', 4, 0xC2, 0, 30, 0, 0];
    packet.extend([0, 5]);
    packet.extend(b"kroma");
    packet.extend([0, 6]);
    packet.extend(b"secret");
    packet
}

#[test]
fn a_viewing_goes_to_the_broker_once_it_accepts_the_connection() {
    let mut wire = Wire::answering(&ACCEPTED);
    let payload = br#"{"event":"started"}"#;

    let letter = mqtt::letter(&broker(), "started", payload).unwrap();
    mqtt::exchange(&mut wire, &broker(), &letter).unwrap();

    let mut expected = connect_packet();
    expected.extend([0x30, 34, 0, 13]);
    expected.extend(b"kroma/started");
    expected.extend(payload);
    expected.extend([0xE0, 0]);
    assert_eq!(wire.said, expected);
}

#[test]
fn a_broker_that_refuses_the_password_or_hangs_up_gets_no_message() {
    let mut refusing = Wire::answering(&BAD_PASSWORD);
    let mut silent = Wire::answering(&[]);
    let mut strange = Wire::answering(b"HTTP");
    let letter = mqtt::letter(&broker(), "paused", b"{}").unwrap();

    let refused = mqtt::exchange(&mut refusing, &broker(), &letter).unwrap_err();
    let unanswered = mqtt::exchange(&mut silent, &broker(), &letter);
    let garbled = mqtt::exchange(&mut strange, &broker(), &letter);

    assert!(refused.to_string().contains("password"), "{refused}");
    assert_eq!(refusing.said, connect_packet());
    assert!(unanswered.is_err());
    assert!(garbled.is_err());
}

#[test]
fn a_broker_that_refuses_for_another_reason_says_its_code() {
    let mut wire = Wire::answering(&[0x20, 0x02, 0x00, 0x03]);
    let letter = mqtt::letter(&broker(), "ended", b"{}").unwrap();

    let refused = mqtt::exchange(&mut wire, &broker(), &letter).unwrap_err();

    assert!(refused.to_string().contains("code 3"), "{refused}");
}

#[test]
fn a_broker_is_an_mqtt_address_with_the_usual_port_unless_one_is_given() {
    let address = |url: &str| Broker::at(url).map(|broker| broker.address);

    assert_eq!(
        address("mqtt://broker.lan").as_deref(),
        Some("broker.lan:1883")
    );
    assert_eq!(
        address(" mqtt://10.0.0.9:1884/ ").as_deref(),
        Some("10.0.0.9:1884")
    );
    assert_eq!(
        address("mqtt://[fd00::5]").as_deref(),
        Some("[fd00::5]:1883")
    );
    assert_eq!(
        address("mqtt://[fd00::5]:1884").as_deref(),
        Some("[fd00::5]:1884")
    );
    for refused in [
        "http://broker.lan",
        "mqtts://broker.lan",
        "mqtt://user:pass@broker.lan",
        "mqtt://",
        "",
    ] {
        assert_eq!(address(refused), None, "{refused}");
    }
}

#[test]
fn the_topic_and_the_sign_in_keep_what_was_typed_and_drop_what_is_blank() {
    let at = || Broker::at("mqtt://broker.lan").unwrap();

    let typed = at()
        .signed_in(Some(" kroma "), Some("  "))
        .under(Some("/home/tv/"));
    let wildcard = at().under(Some("home/#"));
    let blank = at().under(Some(" "));

    assert_eq!(
        (typed.user.as_deref(), typed.password),
        (Some("kroma"), None)
    );
    assert_eq!(typed.topic, "home/tv");
    assert_eq!(wildcard.topic, "kroma");
    assert_eq!(blank.topic, "kroma");
}

#[test]
fn a_long_message_says_its_length_in_more_than_one_byte() {
    assert_eq!(mqtt::remaining_length(0), [0x00]);
    assert_eq!(mqtt::remaining_length(127), [0x7F]);
    assert_eq!(mqtt::remaining_length(321), [0xC1, 0x02]);
    assert_eq!(mqtt::remaining_length(16_384), [0x80, 0x80, 0x01]);
}

#[cfg(not(target_family = "wasm"))]
#[kroma::test]
async fn a_broker_that_takes_a_viewing_is_reported_as_delivered() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let to = Destinations {
        mqtt_broker: Some(format!("mqtt://{}", listener.local_addr().unwrap())),
        server_network: true,
        ..Destinations::default()
    };
    let ended = Message::of(&viewing("viewing.ended", Some("d1")), None, None);
    let hearing = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        stream.write_all(&ACCEPTED).unwrap();
        let mut heard = Vec::new();
        stream.read_to_end(&mut heard).unwrap();
        heard
    });

    let deliveries = relay::post(&to, &ended).await;

    let heard = hearing.join().unwrap();
    assert_eq!(
        serde_json::to_value(deliveries).unwrap(),
        json!([{ "to": "mqtt", "delivered": true }])
    );
    assert_eq!(
        heard[..14],
        [0x10, 12, 0, 4, b'M', b'Q', b'T', b'T', 4, 2, 0, 30, 0, 0]
    );
    assert!(heard.ends_with(&[0xE0, 0]));
}

#[kroma::test]
async fn a_broker_that_cannot_be_reached_is_reported_with_the_webhooks() {
    let to = Destinations {
        mqtt_broker: Some("mqtt://127.0.0.1:1".into()),
        server_network: true,
        ..Destinations::default()
    };
    let unset = Destinations {
        mqtt_broker: Some("http://broker.lan".into()),
        server_network: true,
        ..Destinations::default()
    };
    let ended = Message::of(&viewing("viewing.ended", Some("d1")), None, None);

    let deliveries = relay::post(&to, &ended).await;
    let none = relay::post(&unset, &ended).await;

    assert_eq!(
        serde_json::to_value(deliveries).unwrap(),
        json!([{ "to": "mqtt", "delivered": false }])
    );
    assert!(none.is_empty());
}
