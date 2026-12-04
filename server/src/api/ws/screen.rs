use serde::Deserialize;

use super::message::ClientMessage;
use super::seat::Seat;
use super::Viewer;
use crate::services::screens::{Origin, Screen, ScreenDevice, ScreenReply};

const MAX_CLIENT_TEXT: usize = 1 << 20;

#[derive(Deserialize)]
#[serde(tag = "type")]
enum ScreenMessage {
    #[serde(rename = "screen.hello")]
    Hello {
        #[serde(rename = "screenId")]
        screen_id: String,
        #[serde(default)]
        name: String,
        #[serde(default)]
        platform: String,
    },
    #[serde(rename = "screen.reply")]
    Reply {
        #[serde(rename = "requestId")]
        request_id: String,
        screen: Screen,
    },
}

pub(super) fn read(seat: &Seat, who: &Viewer, text: &str) -> Option<ClientMessage> {
    if text.len() > MAX_CLIENT_TEXT {
        return None;
    }
    match serde_json::from_str::<ScreenMessage>(text) {
        Ok(message) if who.is_admin => {
            handle(seat, who, message);
            None
        }
        Ok(_) => None,
        Err(_) => serde_json::from_str(text).ok(),
    }
}

fn handle(seat: &Seat, who: &Viewer, message: ScreenMessage) {
    let from = Origin {
        user_id: &who.id,
        connection: seat.connection,
    };
    let screens = &seat.state.sockets.screens;
    match message {
        ScreenMessage::Hello {
            screen_id,
            name,
            platform,
        } => {
            let device = ScreenDevice {
                id: screen_id,
                name,
                platform,
            };
            screens.hello(from, device);
        }
        ScreenMessage::Reply { request_id, screen } => {
            screens.answer(from, ScreenReply { request_id, screen });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::test_support::test_app;

    const HELLO: &str = r#"{"type":"screen.hello","screenId":"tv-salon-01","name":"Salon"}"#;

    fn viewer(is_admin: bool) -> Viewer {
        Viewer {
            id: "alice".to_string(),
            username: "alice".to_string(),
            avatar_url: None,
            network: "LAN".to_string(),
            ip: "127.0.0.1".to_string(),
            can_cast: true,
            is_admin,
            device: None,
        }
    }

    #[tokio::test]
    async fn an_admin_account_lists_the_screen_that_says_hello() {
        let t = test_app();
        let seat = Seat::open(&t.state, None);

        let passed_on = seat.read(&viewer(true), HELLO);

        assert!(passed_on.is_none());
        assert_eq!(t.state.sockets.screens.roster("alice").len(), 1);
    }

    #[tokio::test]
    async fn an_account_with_no_admin_capability_lists_no_screen() {
        let t = test_app();
        let seat = Seat::open(&t.state, None);

        let passed_on = seat.read(&viewer(false), HELLO);

        assert!(passed_on.is_none());
        assert!(t.state.sockets.screens.roster("alice").is_empty());
    }
}
