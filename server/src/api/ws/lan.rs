use kroma_module_wire::{LanFailure, PinnedAnswer};
use serde::Deserialize;

use super::seat::Seat;
use crate::services::lan_requests::LanReply;

#[derive(Deserialize)]
#[serde(tag = "type")]
enum LanMessage {
    #[serde(rename = "lan.hello")]
    Hello,
    #[serde(rename = "lan.answer")]
    Answer {
        #[serde(rename = "requestId")]
        request_id: String,
        #[serde(flatten)]
        reply: Reply,
    },
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Reply {
    Answered(PinnedAnswer),
    Failed { failure: LanFailure },
}

impl From<Reply> for LanReply {
    fn from(reply: Reply) -> Self {
        match reply {
            Reply::Answered(answer) => Ok(answer),
            Reply::Failed { failure } => Err(failure),
        }
    }
}

pub(super) fn read(seat: &Seat, text: &str) -> bool {
    let Ok(message) = serde_json::from_str::<LanMessage>(text) else {
        return false;
    };
    let lan = &seat.state.sockets.lan;
    match message {
        LanMessage::Hello => {
            if let Some(device) = &seat.device {
                lan.listen(seat.connection, device);
            }
        }
        LanMessage::Answer { request_id, reply } => {
            lan.answer(seat.connection, &request_id, reply.into());
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::test_support::test_app;

    const SALON: &str = "tv-salon-01";

    #[tokio::test]
    async fn a_television_whose_session_names_a_device_listens_under_that_id() {
        let t = test_app();
        let seat = Seat::open(&t.state, Some(SALON.to_string()));

        let read = read(&seat, r#"{"type":"lan.hello"}"#);

        assert!(read);
        assert_eq!(t.state.sockets.lan.televisions(), vec![SALON.to_string()]);
    }

    #[tokio::test]
    async fn a_session_with_no_device_lists_no_television() {
        let t = test_app();
        let seat = Seat::open(&t.state, None);

        read(&seat, r#"{"type":"lan.hello"}"#);

        assert!(t.state.sockets.lan.televisions().is_empty());
    }

    #[tokio::test]
    async fn a_closed_socket_takes_its_television_off_the_list() {
        let t = test_app();
        let seat = Seat::open(&t.state, Some(SALON.to_string()));
        read(&seat, r#"{"type":"lan.hello"}"#);

        drop(seat);

        assert!(t.state.sockets.lan.televisions().is_empty());
    }

    #[test]
    fn a_failure_and_an_answer_read_as_the_reply_they_carry() {
        let failed: LanMessage =
            serde_json::from_str(r#"{"type":"lan.answer","requestId":"r","failure":"otherKey"}"#)
                .unwrap();
        let answered: LanMessage = serde_json::from_str(
            r#"{"type":"lan.answer","requestId":"r","status":200,"body":"[]","key":"k"}"#,
        )
        .unwrap();

        let LanMessage::Answer { reply: failed, .. } = failed else {
            panic!("not an answer")
        };
        let LanMessage::Answer {
            reply: answered, ..
        } = answered
        else {
            panic!("not an answer")
        };
        assert_eq!(LanReply::from(failed), Err(LanFailure::OtherKey));
        assert_eq!(LanReply::from(answered).map(|a| a.status), Ok(200));
    }

    #[test]
    fn another_message_is_left_to_the_next_reader() {
        let t = test_app();
        let seat = Seat::open(&t.state, None);

        assert!(!read(&seat, r#"{"type":"cast.attach"}"#));
    }
}
