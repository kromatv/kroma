//! What devices announce on the local network, linked only into a module built
//! with the `lan-notices` feature.

use kroma_module_host::outside::LanReply;

use super::kroma::module::lan;
use super::outside::reply_of;

pub(super) fn heard(target: &str) -> Result<Vec<LanReply>, String> {
    lan::heard(target).map(|replies| replies.into_iter().map(reply_of).collect())
}
