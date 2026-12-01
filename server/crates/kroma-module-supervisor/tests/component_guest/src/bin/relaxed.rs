use std::arch::wasm32::{f32x4_splat, i32x4_extract_lane, i32x4_relaxed_trunc_f32x4};

use axum::Router;
use axum::routing::get;
use kroma_module_runtime::RemoteHost;
use kroma_module_sdk::host::ServerModule;

#[target_feature(enable = "relaxed-simd")]
fn truncated(value: f32) -> i32 {
    i32x4_extract_lane::<0>(i32x4_relaxed_trunc_f32x4(f32x4_splat(value)))
}

async fn echo() -> String {
    // SAFETY: wasmtime's optimising compiler, which runs this component, implements relaxed SIMD.
    let truncated = unsafe { truncated(std::hint::black_box(2.5)) };
    format!("still here {truncated}")
}

struct Relaxed;

#[kroma_module_sdk::host::async_trait]
impl ServerModule<RemoteHost> for Relaxed {
    fn id(&self) -> &'static str {
        "tv.example.relaxed"
    }
}

kroma_module_runtime::module_main!(
    |_host| Router::new().route("/echo", get(echo)),
    vec![Box::new(Relaxed)]
);
