//! Cross-module point plumbing: resolving whichever modules currently answer a
//! point, calling one over the wire, and the service registry a host reaches its
//! own singletons through.

use std::any::{Any, TypeId};
use std::sync::Arc;

use super::HostCtx;

/// One live answer to a point: which module contributes it, under which instance
/// name (`None` when the point takes a single contribution), and where to reach
/// that module's process.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Contribution {
    pub module_id: String,
    pub instance: Option<String>,
    pub base_url: String,
    pub token: String,
}

impl Contribution {
    /// A [`Resolver`] pinned to this one answer, for a caller that has already
    /// picked which of a point's contributions it means. It does not re-resolve.
    pub fn resolver(&self) -> Resolver {
        let endpoint = (self.base_url.clone(), self.token.clone());
        Arc::new(move || Some(endpoint.clone()))
    }
}

/// Resolves the module currently answering a point: its `(base_url, auth_token)`,
/// or `None` when nothing installed and running answers it.
pub type Resolver = Arc<dyn Fn() -> Option<(String, String)> + Send + Sync>;

/// A [`Resolver`] pinned to `point`'s contribution as it is right now, narrowed
/// to one `instance` when the point takes several.
pub fn pinned_resolver(
    host: &dyn HostCtx,
    point: &str,
    instance: Option<&str>,
) -> Option<Resolver> {
    answering(host, point, instance).map(|found| found.resolver())
}

fn answering(host: &dyn HostCtx, point: &str, instance: Option<&str>) -> Option<Contribution> {
    host.contributions(point)
        .into_iter()
        .find(|found| instance.is_none() || found.instance.as_deref() == instance)
}

/// Serialize `body`, POST it to the provider's `/_port/<path>` with the bearer
/// token, and unwrap the `Result<T, String>` envelope it returns.
pub fn call<B: serde::Serialize, T: serde::de::DeserializeOwned>(
    resolve: &Resolver,
    path: &str,
    body: &B,
) -> anyhow::Result<T> {
    let out: Result<T, String> = call_raw(resolve, path, body)?;
    out.map_err(|e| anyhow::anyhow!(e))
}

/// [`call`] with the path derived from the point name, as `<point>/<method>`, so
/// a caller holds one string rather than a point name and an unrelated URL prefix.
pub fn call_point<B: serde::Serialize, T: serde::de::DeserializeOwned>(
    resolve: &Resolver,
    point: &str,
    method: &str,
    body: &B,
) -> anyhow::Result<T> {
    call(resolve, &format!("{point}/{method}"), body)
}

/// Like [`call`] but the provider returns `T` directly (no `Result` envelope),
/// for point methods returning `Option<_>` / infallible values.
pub fn call_raw<B: serde::Serialize, T: serde::de::DeserializeOwned>(
    resolve: &Resolver,
    path: &str,
    body: &B,
) -> anyhow::Result<T> {
    let (base, token) =
        resolve().ok_or_else(|| anyhow::anyhow!("no module contributes this point"))?;
    let resp = kroma_http::Loopback::new()
        .header("authorization", format!("Bearer {token}"))
        .post_json(
            &format!("{base}/_port/{path}"),
            &serde_json::to_value(body)?,
        )?
        .ensure_ok()?;
    resp.json()
}

pub fn service<T: Any + Send + Sync>(host: &dyn HostCtx) -> Option<Arc<T>> {
    host.get_service(TypeId::of::<T>())?.downcast::<T>().ok()
}

#[cfg(test)]
mod tests;
