//! Delivery through the operator's own SMTP server.

#![expect(
    clippy::disallowed_types,
    reason = "the SMTP client: deliver asks the egress gate before it dials and records its exchange"
)]

use std::time::Instant;

use kroma_http::address::WebTarget;
use kroma_http::egress::{self, Exchange, Outgoing};
use lettre::{
    error::Error as BuildError,
    message::{Attachment, MessageBuilder, MultiPart, SinglePart},
    transport::smtp::{authentication::Credentials, response::Response, Error},
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};

use crate::i18n;
use crate::services::settings::Settings;

use super::render::{LOGO_CID, LOGO_PNG};
use super::{Rendered, PURPOSE};

const METHOD: &str = "SMTP";
const NO_PROXY: &str = "mail cannot be sent through a proxy";

pub(super) async fn send_smtp(
    settings: &Settings,
    to: &str,
    rendered: &Rendered,
) -> Result<(), String> {
    let logo = Attachment::new_inline(LOGO_CID.to_string()).body(
        LOGO_PNG.to_vec(),
        "image/png".parse().map_err(|e| format!("logo mime: {e}"))?,
    );
    let parts = MultiPart::related()
        .singlepart(SinglePart::plain(rendered.text.clone()))
        .singlepart(SinglePart::html(rendered.html.clone()))
        .singlepart(logo);
    let msg = addressed(settings, to)?.subject(rendered.subject.clone());
    deliver(settings, msg.multipart(parts)).await
}

/// A short plain-text probe to the admin's own address, proving host, port,
/// TLS, auth and deliverability in one shot: the "Test" button of the Email
/// settings group. Deliberately not the skeleton: this diagnoses the channel,
/// not the template.
pub async fn send_test(settings: &Settings, to: &str, locale: &str) -> Result<(), String> {
    let text = SinglePart::plain(i18n::t(locale, "email.test.text", &[]));
    let subject = i18n::t(locale, "email.test.subject", &[]);
    let msg = addressed(settings, to)?.subject(subject);
    deliver(settings, msg.singlepart(text)).await
}

fn addressed(settings: &Settings, to: &str) -> Result<MessageBuilder, String> {
    let from = settings.get_str("smtpFrom");
    if from.is_empty() {
        return Err("smtpFrom is empty".into());
    }
    Ok(Message::builder()
        .from(from.parse().map_err(|e| format!("from: {e}"))?)
        .to(to.parse().map_err(|e| format!("to: {e}"))?))
}

async fn deliver(settings: &Settings, msg: Result<Message, BuildError>) -> Result<(), String> {
    let msg = msg.map_err(|e| e.to_string())?;
    let host = settings.get_str("smtpHost");
    if host.is_empty() {
        return Err("smtpHost is empty".into());
    }
    let port = settings.get_i64("smtpPort") as u16;
    let started = Instant::now();
    let ruling = egress::decide(&Outgoing {
        purpose: PURPOSE,
        method: METHOD,
        target: WebTarget {
            https: false,
            host: host.clone(),
            port,
        },
    });
    let (mut exchange, refusal) =
        Exchange::direct_only(PURPOSE, METHOD, host, port, ruling, NO_PROXY);
    let outcome = match refusal {
        Some(refusal) => Err(refusal),
        None => {
            exchange.bytes_out = msg.formatted().len() as u64;
            let sent = send(settings, &exchange.host, port, msg).await;
            let code = sent.as_ref().map_or_else(Error::status, |said| Some(said.code()));
            exchange.status = code.map(u16::from);
            sent.map(|_| ()).map_err(|e| e.to_string())
        }
    };
    exchange.duration_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
    exchange.error = outcome
        .as_ref()
        .err()
        .map(|e| egress::scrubbed(e, "", &exchange.host));
    egress::record(exchange);
    outcome
}

async fn send(settings: &Settings, host: &str, port: u16, msg: Message) -> Result<Response, Error> {
    let credentials = Credentials::new(
        settings.get_str("smtpUsername"),
        settings.get_str("smtpPassword"),
    );
    AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(host)?
        .port(port)
        .credentials(credentials)
        .build()
        .send(msg)
        .await
}
