use std::process::ExitCode;

use crate::Module;

/// The argument a module's native build answers with its route table, as
/// JSON on stdout: what `kroma` writes the module's generated client from.
pub const API_ARG: &str = "--api";

/// A module's `main` built for any target but a WebAssembly component: the
/// route table when asked for it with [`API_ARG`], else the refusal to start.
pub fn native_main(module: &impl Module) -> ExitCode {
    if std::env::args().nth(1).as_deref() != Some(API_ARG) {
        return kroma_module_runtime::refuse_native(|_| axum::Router::new(), Vec::new());
    }
    match serde_json::to_string(&module.routes().api().unwrap_or_default()) {
        Ok(table) => {
            println!("{table}");
            ExitCode::SUCCESS
        }
        Err(_) => ExitCode::FAILURE,
    }
}
