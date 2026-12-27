use std::process::ExitCode;

use crate::Module;

/// The argument a module's native build answers with its route table, as
/// JSON on stdout: what `kroma` writes the module's generated client from.
pub const API_ARG: &str = "--api";

/// A module's `main` built for any target but a WebAssembly component: the
/// route table when asked for it with [`API_ARG`], else the refusal to start.
pub fn native_main(module: &impl Module) -> ExitCode {
    run(module, std::env::args())
}

fn run(module: &impl Module, mut args: impl Iterator<Item = String>) -> ExitCode {
    if args.nth(1).as_deref() != Some(API_ARG) {
        return kroma_module_runtime::refuse_native(|_| axum::Router::new(), Vec::new());
    }
    print_table(serde_json::to_string(
        &module.routes().api().unwrap_or_default(),
    ))
}

fn print_table(table: serde_json::Result<String>) -> ExitCode {
    match table {
        Ok(table) => {
            println!("{table}");
            ExitCode::SUCCESS
        }
        Err(_) => ExitCode::FAILURE,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Bare;

    impl Module for Bare {}

    crate::main!(Bare);

    fn args(words: &[&str]) -> impl Iterator<Item = String> {
        words
            .iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .into_iter()
    }

    #[test]
    fn a_native_build_asked_for_its_api_prints_the_table() {
        let code = run(&Bare, args(&["module", API_ARG]));

        assert_eq!(code, ExitCode::SUCCESS);
    }

    #[test]
    fn a_native_build_started_without_the_api_argument_refuses_to_run() {
        let code = run(&Bare, args(&["module"]));

        assert_eq!(code, ExitCode::FAILURE);
    }

    #[test]
    fn a_native_main_under_the_test_runner_refuses_to_run() {
        let code = main();

        assert_eq!(code, ExitCode::FAILURE);
    }

    #[test]
    fn a_table_that_cannot_be_written_fails() {
        let failed = serde_json::from_str::<serde_json::Value>("{").map(|_| String::new());

        let code = print_table(failed);

        assert_eq!(code, ExitCode::FAILURE);
    }
}
