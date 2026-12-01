use proc_macro2::Span;
use syn::parse::{Parse, ParseStream};
use syn::{Ident, LitStr, Token};

use super::case::Rename;

pub(super) struct RouteArgs {
    pub(super) path: LitStr,
    pub(super) requires: Option<LitStr>,
}

impl Parse for RouteArgs {
    fn parse(input: ParseStream) -> syn::Result<Self> {
        let mut args = Self {
            path: input.parse()?,
            requires: None,
        };
        while another(input)? {
            args.read_setting(input)?;
        }
        Ok(args)
    }
}

impl RouteArgs {
    fn read_setting(&mut self, input: ParseStream) -> syn::Result<()> {
        let key: Ident = input.parse()?;
        input.parse::<Token![=]>()?;
        if key != "requires" || self.requires.is_some() {
            return Err(syn::Error::new(
                key.span(),
                "a route attribute takes its path and, once, `requires = \"<permission>\"`",
            ));
        }
        self.requires = Some(input.parse()?);
        Ok(())
    }
}

fn another(input: ParseStream) -> syn::Result<bool> {
    Ok(input.parse::<Option<Token![,]>>()?.is_some() && !input.is_empty())
}

pub(super) fn permission_variant(requires: &LitStr) -> syn::Result<Ident> {
    let key = requires.value();
    let words: Vec<&str> = key.split('.').collect();
    let readable = words
        .iter()
        .all(|word| !word.is_empty() && word.chars().all(|c| c.is_ascii_lowercase()));
    if !readable {
        return Err(syn::Error::new(
            requires.span(),
            format!("`{key}` is not a permission key like `settings.manage`"),
        ));
    }
    let name = Rename::Pascal.field(&words.join("_"));
    Ok(Ident::new(&name, requires.span()))
}

pub(super) fn hidden(name: &str, span: Span) -> Ident {
    Ident::new(&format!("__kroma_route_{name}"), span)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_permission_key_names_its_variant() {
        let requires = LitStr::new("settings.manage", Span::call_site());

        let variant = permission_variant(&requires).unwrap();

        assert_eq!(variant, "SettingsManage");
    }

    #[test]
    fn a_one_word_permission_names_its_variant() {
        let requires = LitStr::new("playback", Span::call_site());

        let variant = permission_variant(&requires).unwrap();

        assert_eq!(variant, "Playback");
    }

    #[test]
    fn a_key_that_is_not_dotted_lowercase_is_refused() {
        let requires = LitStr::new("Settings Manage", Span::call_site());

        let variant = permission_variant(&requires);

        assert!(variant.is_err());
    }

    #[test]
    fn the_path_and_the_permission_are_read() {
        let args: RouteArgs = syn::parse_str(r#""/roku", requires = "settings.manage""#).unwrap();

        assert_eq!(args.path.value(), "/roku");
        assert_eq!(
            args.requires.map(|r| r.value()),
            Some("settings.manage".to_string())
        );
    }

    #[test]
    fn a_trailing_comma_is_read() {
        let args: RouteArgs = syn::parse_str(r#""/roku","#).unwrap();

        assert!(args.requires.is_none());
    }

    #[test]
    fn each_malformed_attribute_is_refused_with_what_is_wrong() {
        let cases = [
            (
                r#""/roku", requires = "a", requires = "b""#,
                "once, `requires",
            ),
            (r#""/roku", requires "a""#, "expected `=`"),
            (r#""/roku" requires = "a""#, "unexpected token"),
            (r#""/roku", requires = 3"#, "expected string literal"),
            (r#"3"#, "expected string literal"),
            (r#""/roku", = "a""#, "expected identifier"),
        ];

        for (attr, problem) in cases {
            let refused = syn::parse_str::<RouteArgs>(attr)
                .err()
                .map(|e| e.to_string());

            assert!(
                refused.as_deref().is_some_and(|e| e.contains(problem)),
                "{attr}: {refused:?}"
            );
        }
    }

    #[test]
    fn a_hidden_route_is_named_after_its_handler() {
        let name = hidden("list", Span::call_site());

        assert_eq!(name, "__kroma_route_list");
    }

    #[test]
    fn an_unknown_key_is_refused() {
        let args = syn::parse_str::<RouteArgs>(r#""/roku", role = "admin""#);

        assert!(args.is_err());
    }
}
