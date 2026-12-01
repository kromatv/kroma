mod expansion;
mod problems;
mod wire;

use proc_macro2::TokenStream;

fn tokens(code: &str) -> TokenStream {
    code.parse().unwrap()
}

fn compact(code: &TokenStream) -> String {
    code.to_string().split_whitespace().collect()
}

fn route(method: &'static str, attr: &str, item: &str) -> String {
    compact(&super::route(method, tokens(attr), tokens(item)))
}

fn wire(item: &str) -> String {
    compact(&super::wire(tokens(item)))
}

fn dto(attr: &str, item: &str) -> String {
    compact(&super::dto(tokens(attr), tokens(item)))
}

fn collect(input: &str) -> String {
    compact(&super::collect(tokens(input)))
}
