pub(crate) fn attribute(args: &str) -> String {
    let args = args.trim();
    let more = if args.is_empty() {
        String::new()
    } else {
        format!(", {args}")
    };
    format!("#[::kroma::tokio::test(crate = \"::kroma::tokio\"{more})]")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_bare_test_runs_on_the_runtime_kroma_re_exports() {
        assert_eq!(
            attribute(""),
            "#[::kroma::tokio::test(crate = \"::kroma::tokio\")]"
        );
    }

    #[test]
    fn the_arguments_tokio_takes_are_passed_on() {
        assert_eq!(
            attribute("start_paused = true"),
            "#[::kroma::tokio::test(crate = \"::kroma::tokio\", start_paused = true)]"
        );
    }
}
