use kroma_module_sdk::http::{Loopback, Response};
use serde_json::{Map, Value, json};

use super::report::Report;
use crate::point::{Envelope, MethodInfo};

const UNKNOWN_KEY: &str = "keyNoContractHas";
const REFUSALS: [u16; 3] = [400, 415, 422];

pub(super) struct Wire {
    pub(super) base: String,
    pub(super) token: String,
    pub(super) point: &'static str,
}

impl Wire {
    fn post(&self, method: &str, body: &[u8]) -> Result<Response, String> {
        let url = format!("{}/_port/{}/{method}", self.base, self.point);
        Loopback::new()
            .header("authorization", format!("Bearer {}", self.token))
            .post_bytes(&url, "application/json", body)
            .map_err(|e| format!("{e:#}"))
    }
}

pub(super) struct Probe<'a> {
    wire: &'a Wire,
    info: &'a MethodInfo,
    report: &'a mut Report,
}

impl<'a> Probe<'a> {
    pub(super) fn new(wire: &'a Wire, info: &'a MethodInfo, report: &'a mut Report) -> Self {
        Self { wire, info, report }
    }

    pub(super) fn check(&mut self, asks: &[Value]) {
        if !self.mounted() {
            return;
        }
        for ask in asks {
            let ask = with_unknown_key(ask.clone()).to_string();
            if let Some(answered) = self.reach(ask.as_bytes()) {
                self.answer("an ask with an unknown key", &answered);
            }
        }
        let refused = self.reach(b"").map(|answered| answered.status);
        if let Some(status) = refused.filter(|status| REFUSALS.contains(status)) {
            self.warn(format!("refuses an empty body with {status}"));
        }
    }

    fn mounted(&mut self) -> bool {
        let Some(first) = self.reach(b"{}") else {
            return false;
        };
        let unrouted = unrouted(self.info.envelope, &first);
        match first.status {
            404 if unrouted && self.info.optional => false,
            404 | 405 if unrouted => {
                self.fail(format!("is not mounted ({})", first.status));
                false
            }
            _ => {
                self.answer("`{}`", &first);
                true
            }
        }
    }

    fn reach(&mut self, body: &[u8]) -> Option<Response> {
        let answered = self.wire.post(self.info.name, body);
        answered
            .map_err(|why| self.fail(format!("cannot be reached: {why}")))
            .ok()
    }

    fn answer(&mut self, asked: &str, answered: &Response) {
        let status = answered.status;
        if REFUSALS.contains(&status) {
            return self.fail(format!(
                "refuses {asked} with {status}: {}",
                answered.text()
            ));
        }
        match (self.info.envelope, status) {
            (Envelope::Result, 200) => self.result_envelope(answered),
            (Envelope::Bare, 200) => self.bare_envelope(answered),
            (Envelope::Bare, 502) | (Envelope::Bytes, 404 | 502) => {}
            (Envelope::Bytes, 200) if is_octet_stream(answered) => {}
            (envelope, _) => {
                let text: String = answered.text().chars().take(200).collect();
                self.fail(format!(
                    "answers {status} {text:?}, outside the {envelope:?} envelope"
                ));
            }
        }
    }

    fn result_envelope(&mut self, answered: &Response) {
        let Some(sent) = self.json(answered) else {
            return;
        };
        let only = sent
            .as_object()
            .filter(|keys| keys.len() == 1)
            .and_then(|keys| keys.iter().next());
        match only {
            Some((key, ok)) if key == "Ok" => self.shape(ok.clone()),
            Some((key, Value::String(_))) if key == "Err" => {}
            _ => self.fail(format!(
                "answers {sent}, which is neither {{\"Ok\": …}} nor {{\"Err\": text}}"
            )),
        }
    }

    fn bare_envelope(&mut self, answered: &Response) {
        if let Some(sent) = self.json(answered) {
            self.shape(sent);
        }
    }

    fn json(&mut self, answered: &Response) -> Option<Value> {
        let read = answered.json::<Value>();
        read.map_err(|e| self.fail(format!("answers no JSON: {e:#}")))
            .ok()
    }

    fn shape(&mut self, sent: Value) {
        match self.info.reread(sent.clone()) {
            Ok(read) => self.compare((&sent, &read), ""),
            Err(why) => self.fail(format!("answers what the contract cannot read: {why}")),
        }
    }

    fn compare(&mut self, (sent, read): (&Value, &Value), path: &str) {
        match (sent, read) {
            (Value::Object(sent), Value::Object(read)) => self.compare_keys((sent, read), path),
            (Value::Array(sent), Value::Array(read)) => {
                for (index, pair) in sent.iter().zip(read).enumerate() {
                    self.compare(pair, &format!("{path}/{index}"));
                }
            }
            _ => {}
        }
    }

    fn compare_keys(
        &mut self,
        (sent, read): (&Map<String, Value>, &Map<String, Value>),
        path: &str,
    ) {
        for (key, value) in sent {
            let at = format!("{path}/{key}");
            match read.get(key) {
                Some(again) => self.compare((value, again), &at),
                None if value.is_null() => {}
                None => self.fail(format!("answers `{at}`, which the contract lacks")),
            }
        }
        for key in read.keys().filter(|key| !sent.contains_key(*key)) {
            self.warn(format!("leaves out `{path}/{key}`"));
        }
    }

    fn fail(&mut self, what: String) {
        self.report.fail(self.info.name, what);
    }

    fn warn(&mut self, what: String) {
        self.report.warn(self.info.name, what);
    }
}

fn with_unknown_key(ask: Value) -> Value {
    match ask {
        Value::Object(mut fields) => {
            fields.insert(UNKNOWN_KEY.to_owned(), json!(true));
            Value::Object(fields)
        }
        other => other,
    }
}

fn is_octet_stream(answered: &Response) -> bool {
    let kind = answered.header("content-type");
    kind.is_some_and(|kind| kind.starts_with("application/octet-stream"))
}

fn unrouted(envelope: Envelope, answered: &Response) -> bool {
    answered.status == 405 || envelope != Envelope::Bytes || answered.text().is_empty()
}
