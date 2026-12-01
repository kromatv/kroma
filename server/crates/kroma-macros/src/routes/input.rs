use proc_macro2::Ident;
use quote::format_ident;
use syn::{FnArg, GenericArgument, ItemFn, Pat, PatType, PathArguments, PathSegment, Type};

#[derive(PartialEq)]
pub(super) enum Role {
    Extractor,
    User,
    Param,
    Body,
}

pub(super) struct Input {
    pub(super) ident: Ident,
    pub(super) ty: Type,
    pub(super) role: Role,
}

pub(super) fn classify(
    method: &str,
    handler: &ItemFn,
    params: &[String],
) -> syn::Result<Vec<Input>> {
    let mut inputs: Vec<Input> = Vec::new();
    for (index, input) in handler.sig.inputs.iter().enumerate() {
        let FnArg::Typed(typed) = input else {
            continue;
        };
        let input = Input::of(index, typed, params);
        if input.role == Role::Body && !takes_body(method, &inputs) {
            return Err(syn::Error::new_spanned(
                typed,
                "an attribute route takes `Ctx`, `User`, its path parameters and, on a POST or a PUT, one JSON body; anything else is a plain axum route",
            ));
        }
        inputs.push(input);
    }
    Ok(inputs)
}

fn takes_body(method: &str, inputs: &[Input]) -> bool {
    !matches!(method, "GET" | "DELETE") && inputs.iter().all(|i| i.role != Role::Body)
}

impl Input {
    fn of(index: usize, typed: &PatType, params: &[String]) -> Self {
        let role = role_of(&typed.pat, &typed.ty, params);
        let ident = match (&role, typed.pat.as_ref()) {
            (Role::Param, Pat::Ident(named)) => named.ident.clone(),
            _ => format_ident!("__kroma_arg{index}"),
        };
        Self {
            ident,
            ty: (*typed.ty).clone(),
            role,
        }
    }
}

fn role_of(pat: &Pat, ty: &Type, params: &[String]) -> Role {
    if is_param(pat, params) {
        Role::Param
    } else if is_bare(ty, "User") {
        Role::User
    } else if is_bare(ty, "Ctx") || is_optional_user(ty) {
        Role::Extractor
    } else {
        Role::Body
    }
}

fn is_param(pat: &Pat, params: &[String]) -> bool {
    matches!(pat, Pat::Ident(named) if params.iter().any(|param| named.ident == param))
}

fn is_bare(ty: &Type, name: &str) -> bool {
    last_segment(ty).is_some_and(|segment| segment.ident == name && segment.arguments.is_none())
}

fn is_optional_user(ty: &Type) -> bool {
    last_segment(ty)
        .filter(|segment| segment.ident == "Option")
        .and_then(|segment| first_type(&segment.arguments))
        .is_some_and(|inner| is_bare(inner, "User"))
}

fn last_segment(ty: &Type) -> Option<&PathSegment> {
    let Type::Path(path) = ty else {
        return None;
    };
    path.path.segments.last()
}

fn first_type(arguments: &PathArguments) -> Option<&Type> {
    let PathArguments::AngleBracketed(args) = arguments else {
        return None;
    };
    match args.args.first() {
        Some(GenericArgument::Type(inner)) => Some(inner),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_receiver_is_passed_over_and_keeps_its_place_in_the_numbering() {
        let handler: ItemFn = syn::parse_quote!(
            async fn p(&self, note: Note) {}
        );

        let inputs = classify("POST", &handler, &[]).unwrap();

        assert_eq!(inputs.len(), 1);
        assert_eq!(inputs[0].ident, "__kroma_arg1");
    }
}
