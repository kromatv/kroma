//! Answers that go out on a connection of their own. A client puts every request it
//! has for an address on one HTTP/2 connection, and one connection carries only so
//! much at a time to somebody far away.

use std::convert::Infallible;
use std::error::Error;
use std::fmt;
use std::net::SocketAddr;

use axum::{Router, ServiceExt};
use axum::extract::Request;
use axum::extract::connect_info::IntoMakeServiceWithConnectInfo;
use axum::http::{StatusCode, Version};
use axum::response::{IntoResponse, Response};
use h2::Reason;
use tower::util::MapResult;

use crate::api::error::json_error;

#[derive(Clone, Copy)]
struct AskOverHttp1;

/// The request is asked again over HTTP/1.1.
#[derive(Debug)]
pub struct AskedAgain(h2::Error);

type Answered = Result<Response, Infallible>;
type OrAskedAgain = Result<Response, AskedAgain>;

/// What a listener that speaks HTTP/2 serves.
pub type Served = IntoMakeServiceWithConnectInfo<Resetting, SocketAddr>;
type Resetting = MapResult<Router, fn(Answered) -> OrAskedAgain>;

/// `app` for a listener that speaks HTTP/2. A request [`only_on_its_own`] refuses is
/// reset there with `HTTP_1_1_REQUIRED`, and the client asks it again over HTTP/1.1,
/// where each request in flight has a connection.
pub fn served(app: Router) -> Served {
    let app: Resetting = MapResult::new(app, or_reset);
    ServiceExt::<Request>::into_make_service_with_connect_info(app)
}

fn or_reset(answered: Answered) -> OrAskedAgain {
    let response = answered?;
    match response.extensions().get::<AskOverHttp1>() {
        Some(AskOverHttp1) => Err(AskedAgain(Reason::HTTP_1_1_REQUIRED.into())),
        None => Ok(response),
    }
}

impl fmt::Display for AskedAgain {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("this answer goes out on a connection of its own")
    }
}

impl Error for AskedAgain {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        Some(&self.0)
    }
}

impl From<Infallible> for AskedAgain {
    fn from(never: Infallible) -> Self {
        match never {}
    }
}

/// Refuses a request that came by `version` where that shares a connection.
pub fn only_on_its_own(version: Version) -> Result<(), Response> {
    if version < Version::HTTP_2 {
        return Ok(());
    }
    let refused = json_error(StatusCode::MISDIRECTED_REQUEST, "ask for this over HTTP/1.1");
    Err((axum::Extension(AskOverHttp1), refused).into_response())
}

#[cfg(test)]
mod tests;
