//! The Cardigann field/keyword filter pipeline.
//!
//! A filter takes the current string value (plus zero or more arguments) and
//! returns a transformed string. Filters chain in declaration order. Arguments
//! may themselves be templates (`append "{{ if .Config.x }}…{{ end }}"`), so
//! they are rendered against the context before the filter runs.
//!
//! The commonly-used filters are implemented faithfully; unknown filters pass
//! the value through unchanged (a definition using one exotic filter still
//! returns usable releases) - see [`FILTERS`].

mod date;
mod encoding;
mod text;

use crate::context::Context;
use crate::definition::{Filter, TextEncoding};
use crate::template;

use date::{date_parse, reltime};
pub(crate) use encoding::url_encode;
use encoding::{html_decode, html_encode, query_param, url_decode};
pub(crate) use text::re_replace;
use text::{regexp_extract, remove_diacritics, replace, split, trim, valid_filename, validate};

enum Filtering {
    Value(fn(&str) -> String),
    Encoded(fn(&str, TextEncoding) -> String),
    EncodedWith(fn(&str, &str, TextEncoding) -> String),
    With(fn(&str, &str) -> String),
    WithTwo(fn(&str, &str, &str) -> String),
    WithAll(fn(&str, &[String]) -> String),
}

const FILTERS: &[(&[&str], Filtering)] = &[
    (&["re_replace"], Filtering::WithTwo(re_replace)),
    (&["replace"], Filtering::WithTwo(replace)),
    (&["trim"], Filtering::WithAll(trim)),
    (
        &["trimprefix"],
        Filtering::With(|value, prefix| value.trim_prefix(prefix).to_string()),
    ),
    (
        &["trimsuffix"],
        Filtering::With(|value, suffix| value.trim_suffix(suffix).to_string()),
    ),
    (
        &["prepend"],
        Filtering::With(|value, before| format!("{before}{value}")),
    ),
    (
        &["append"],
        Filtering::With(|value, after| format!("{value}{after}")),
    ),
    (&["tolower"], Filtering::Value(str::to_lowercase)),
    (&["toupper"], Filtering::Value(str::to_uppercase)),
    (&["split"], Filtering::WithTwo(split)),
    (&["regexp"], Filtering::With(regexp_extract)),
    (&["htmldecode"], Filtering::Value(html_decode)),
    (&["htmlencode"], Filtering::Value(html_encode)),
    (&["urldecode"], Filtering::Encoded(url_decode)),
    (&["urlencode"], Filtering::Encoded(url_encode)),
    (&["validate"], Filtering::With(validate)),
    (&["validfilename"], Filtering::Value(valid_filename)),
    (&["diacritics"], Filtering::Value(remove_diacritics)),
    (&["querystring"], Filtering::EncodedWith(query_param)),
    (&["dateparse", "date"], Filtering::WithAll(date_parse)),
    (
        &["timeago", "reltime", "fuzzytime", "timeparse"],
        Filtering::Value(reltime),
    ),
];

/// Run a filter chain over `value`.
pub fn apply(value: &str, filters: &[Filter], ctx: &Context) -> String {
    filters.iter().fold(value.to_string(), |value, filter| {
        apply_one(&value, filter, ctx)
    })
}

fn apply_one(value: &str, filter: &Filter, ctx: &Context) -> String {
    let args: Vec<String> = filter
        .args
        .iter()
        .map(|a| template::render(a, ctx))
        .collect();
    let arg = |i: usize| args.get(i).map(String::as_str).unwrap_or_default();
    let named = FILTERS
        .iter()
        .find(|(names, _)| names.contains(&filter.name.as_str()));
    match named {
        Some((_, Filtering::Value(run))) => run(value),
        Some((_, Filtering::Encoded(run))) => run(value, ctx.encoding),
        Some((_, Filtering::EncodedWith(run))) => run(value, arg(0), ctx.encoding),
        Some((_, Filtering::With(run))) => run(value, arg(0)),
        Some((_, Filtering::WithTwo(run))) => run(value, arg(0), arg(1)),
        Some((_, Filtering::WithAll(run))) => run(value, &args),
        None => value.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::definition::Filter;

    pub(super) fn f(name: &str, args: &[&str]) -> Filter {
        Filter {
            name: name.into(),
            args: args.iter().map(|s| s.to_string()).collect(),
        }
    }

    pub(super) fn run(value: &str, filters: &[Filter]) -> String {
        apply(value, filters, &Context::default())
    }

    #[test]
    fn basic_string_filters() {
        assert_eq!(run("Hello", &[f("tolower", &[])]), "hello");
        assert_eq!(run(" x ", &[f("trim", &[])]), "x");
        assert_eq!(run("a-b-c", &[f("replace", &["-", " "])]), "a b c");
        assert_eq!(run("cat=42&x=1", &[f("regexp", &["cat=(\\d+)"])]), "42");
        assert_eq!(run("/a/b/c", &[f("split", &["/", "2"])]), "b");
        assert_eq!(run("/a/b/c", &[f("split", &["/", "-1"])]), "c");
        assert_eq!(
            run(
                "abc",
                &[f("prepend", &["/dl/"]), f("append", &[".torrent"])]
            ),
            "/dl/abc.torrent"
        );
    }

    #[test]
    fn regexp_replace_chain() {
        let out = run("The.Matrix.1999", &[f("re_replace", &["\\.", " "])]);
        assert_eq!(out, "The Matrix 1999");
    }

    #[test]
    fn trim_variants_and_case() {
        // trim with an explicit cut-set trims those chars from both ends.
        assert_eq!(run("**hi**", &[f("trim", &["*"])]), "hi");
        assert_eq!(run("xxabcx", &[f("trim", &["x"])]), "abc");
        assert_eq!(run("/dl/file", &[f("trimprefix", &["/dl/"])]), "file");
        // A prefix/suffix that is not present leaves the value unchanged.
        assert_eq!(run("file", &[f("trimprefix", &["/dl/"])]), "file");
        assert_eq!(
            run("file.torrent", &[f("trimsuffix", &[".torrent"])]),
            "file"
        );
        assert_eq!(run("file", &[f("trimsuffix", &[".torrent"])]), "file");
        assert_eq!(run("abc", &[f("toupper", &[])]), "ABC");
    }

    #[test]
    fn re_replace_invalid_pattern_passes_through() {
        assert_eq!(run("keep me", &[f("re_replace", &["(", "x"])]), "keep me");
    }

    #[test]
    fn unknown_and_debug_filters_pass_value_through() {
        assert_eq!(run("keep", &[f("totally_unknown_filter", &[])]), "keep");
        assert_eq!(run("keep", &[f("hexdump", &[])]), "keep");
        assert_eq!(run("keep", &[f("strdump", &[])]), "keep");
        assert_eq!(run("keep", &[f("widthfix", &[])]), "keep");
    }
}
