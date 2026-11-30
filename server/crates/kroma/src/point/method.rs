use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

use super::{Encoding, Envelope};

/// One point: its name, its major `VERSION`, the `REVISION` within it, and
/// its methods.
pub trait Contract: Sized + Send + Sync + 'static {
    const POINT: &'static str;
    const VERSION: u32;
    const REVISION: u32;

    fn methods() -> &'static [MethodInfo];
}

/// One method of a point: what it is asked, what it answers, and the envelope
/// the answer travels in. An ask over `ASK_BYTES` is refused, and a consumer
/// waits `SECONDS` for the answer.
pub trait Method: 'static {
    type Contract: Contract;
    type Ask: Serialize + DeserializeOwned + Default + Send + 'static;
    type Answer: Serialize + DeserializeOwned + Send + 'static;
    type Envelope: Encoding<Self::Answer>;

    const NAME: &'static str;
    const OPTIONAL: bool = false;
    const ASK_BYTES: usize = 2 * 1024 * 1024;
    const SECONDS: u32 = 60;
    const EXAMPLES: &'static [Example] = &[];
}

/// One exchange the contract file gives as an example, each side as JSON text.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Example {
    pub ask: Option<&'static str>,
    pub answer: Option<&'static str>,
}

/// A [`Method`] as data, for what walks every method of a point.
#[derive(Debug, Clone, Copy)]
pub struct MethodInfo {
    pub name: &'static str,
    pub envelope: Envelope,
    pub optional: bool,
    pub examples: &'static [Example],
    default_ask: fn() -> Value,
    reread: fn(Value) -> Result<Value, String>,
}

impl MethodInfo {
    pub const fn of<M: Method>() -> Self {
        Self {
            name: M::NAME,
            envelope: <M::Envelope as Encoding<M::Answer>>::KIND,
            optional: M::OPTIONAL,
            examples: M::EXAMPLES,
            default_ask: default_ask::<M>,
            reread: reread::<M>,
        }
    }

    /// The method's ask with every field at its default, as JSON.
    pub fn default_ask(&self) -> Value {
        (self.default_ask)()
    }

    /// `answer` read as the method's answer type and written back, or why it
    /// does not read.
    pub fn reread(&self, answer: Value) -> Result<Value, String> {
        (self.reread)(answer)
    }
}

fn default_ask<M: Method>() -> Value {
    serde_json::to_value(M::Ask::default()).unwrap_or_default()
}

fn reread<M: Method>(answer: Value) -> Result<Value, String> {
    let typed: M::Answer = serde_json::from_value(answer).map_err(|e| e.to_string())?;
    serde_json::to_value(typed).map_err(|e| e.to_string())
}
