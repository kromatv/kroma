use proc_macro2::TokenStream;
use quote::{format_ident, quote};
use syn::{FnArg, ItemFn, LitStr, ReturnType, Type};

use super::args::{RouteArgs, hidden, permission_variant};
use super::input::{Input, Role, classify};
use super::path::params_of;

struct Attributed {
    method: &'static str,
    args: RouteArgs,
    handler: ItemFn,
    inputs: Vec<Input>,
    params: Vec<String>,
}

pub(super) fn expand(
    method: &'static str,
    attr: TokenStream,
    item: TokenStream,
) -> syn::Result<TokenStream> {
    let attributed = Attributed::read(method, attr, item)?;
    let route = attributed.route_fn()?;
    let handler = &attributed.handler;
    Ok(quote! { #handler #route })
}

fn check_signature(handler: &ItemFn) -> syn::Result<()> {
    let sig = &handler.sig;
    let refusals = [
        (sig.asyncness.is_none(), "a route handler is an `async fn`"),
        (
            !sig.generics.params.is_empty(),
            "a route handler takes no generic parameters",
        ),
        (
            sig.inputs
                .iter()
                .any(|input| matches!(input, FnArg::Receiver(_))),
            "a route handler is a free function, not a method",
        ),
    ];
    match refusals.into_iter().find(|(refused, _)| *refused) {
        Some((_, message)) => Err(syn::Error::new_spanned(&sig.ident, message)),
        None => Ok(()),
    }
}

fn path_params(path: &LitStr) -> syn::Result<Vec<String>> {
    params_of(&path.value()).map_err(|e| syn::Error::new(path.span(), e))
}

fn answer_type(output: &ReturnType) -> syn::Result<Type> {
    match output {
        ReturnType::Default => Ok(syn::parse_quote!(())),
        ReturnType::Type(_, ty) if matches!(**ty, Type::ImplTrait(_)) => {
            Err(syn::Error::new_spanned(
                ty,
                "an attribute route names the type it answers, so its client knows it",
            ))
        }
        ReturnType::Type(_, ty) => Ok((**ty).clone()),
    }
}

impl Attributed {
    fn read(method: &'static str, attr: TokenStream, item: TokenStream) -> syn::Result<Self> {
        let args: RouteArgs = syn::parse2(attr)?;
        let handler: ItemFn = syn::parse2(item)?;
        check_signature(&handler)?;
        Self::new(method, args, handler)
    }

    fn new(method: &'static str, args: RouteArgs, handler: ItemFn) -> syn::Result<Self> {
        let params = path_params(&args.path)?;
        let inputs = classify(method, &handler, &params)?;
        let attributed = Self {
            method,
            args,
            handler,
            inputs,
            params,
        };
        attributed.check_params()?;
        Ok(attributed)
    }

    fn check_params(&self) -> syn::Result<()> {
        match self.params.iter().find(|param| self.param(param).is_none()) {
            Some(param) => Err(syn::Error::new(
                self.args.path.span(),
                format!(
                    "`{{{param}}}` is in the path, so the handler takes an argument named `{param}`"
                ),
            )),
            None => Ok(()),
        }
    }

    fn param(&self, name: &str) -> Option<&Input> {
        self.inputs
            .iter()
            .find(|input| input.role == Role::Param && input.ident == name)
    }

    fn with_role(&self, role: Role) -> Option<&Input> {
        self.inputs.iter().find(|input| input.role == role)
    }

    fn route_fn(&self) -> syn::Result<TokenStream> {
        let name = &self.handler.sig.ident;
        let vis = &self.handler.vis;
        let route = hidden(&name.to_string(), name.span());
        let answered = answer_type(&self.handler.sig.output)?;
        let extractors = self.extractors();
        let check = self.permission_check()?;
        let call = self.inputs.iter().map(|input| &input.ident);
        let spec = self.spec(&answered);
        let routing = format_ident!("{}", self.method.to_ascii_lowercase());
        Ok(quote! {
            #[doc(hidden)]
            #vis fn #route() -> ::kroma::__private::Route {
                async fn answer(#(#extractors),*) -> ::kroma::axum::response::Response {
                    #check
                    ::kroma::__private::Answer::answer(#name(#(#call),*).await)
                }
                ::kroma::__private::Route::new(#spec, ::kroma::axum::routing::#routing(answer))
            }
        })
    }

    fn extractors(&self) -> Vec<TokenStream> {
        let mut out: Vec<TokenStream> = self
            .inputs
            .iter()
            .filter(|input| matches!(input.role, Role::Extractor | Role::User))
            .map(|Input { ident, ty, .. }| quote! { #ident: #ty })
            .collect();
        out.extend(self.path_extractor());
        if self.args.requires.is_some() && self.with_role(Role::User).is_none() {
            out.push(quote! { __kroma_user: ::kroma::User });
        }
        if let Some(Input { ident, ty, .. }) = self.with_role(Role::Body) {
            out.push(quote! { ::kroma::axum::Json(#ident): ::kroma::axum::Json<#ty> });
        }
        out
    }

    fn path_extractor(&self) -> Option<TokenStream> {
        if self.params.is_empty() {
            return None;
        }
        let ordered: Vec<&Input> = self
            .params
            .iter()
            .filter_map(|param| self.param(param))
            .collect();
        let idents = ordered.iter().map(|input| &input.ident);
        let types = ordered.iter().map(|input| &input.ty);
        Some(quote! {
            ::kroma::axum::extract::Path((#(#idents,)*)): ::kroma::axum::extract::Path<(#(#types,)*)>
        })
    }

    fn permission_check(&self) -> syn::Result<TokenStream> {
        let Some(requires) = &self.args.requires else {
            return Ok(TokenStream::new());
        };
        let variant = permission_variant(requires)?;
        let user = self.with_role(Role::User).map_or_else(
            || format_ident!("__kroma_user"),
            |input| input.ident.clone(),
        );
        Ok(quote! {
            if let ::core::result::Result::Err(denied) = #user.require(::kroma::__private::Permission::#variant) {
                return ::kroma::axum::response::IntoResponse::into_response(denied);
            }
        })
    }

    fn spec(&self, answered: &Type) -> TokenStream {
        let name = self.handler.sig.ident.to_string();
        let method = self.method;
        let path = &self.args.path;
        let requires = match &self.args.requires {
            Some(key) => quote! { ::core::option::Option::Some(#key) },
            None => quote! { ::core::option::Option::None },
        };
        let params = self.params.iter().filter_map(|param| {
            let ty = &self.param(param)?.ty;
            Some(quote! { ::kroma::__private::param::<#ty>(#param) })
        });
        let body = match self.with_role(Role::Body) {
            Some(Input { ty, .. }) => quote! { ::kroma::__private::body::<#ty>() },
            None => quote! { ::core::option::Option::None },
        };
        quote! {
            ::kroma::__private::Spec {
                name: #name,
                method: #method,
                path: #path,
                requires: #requires,
                params: ::std::vec![#(#params),*],
                body: #body,
                answer: <#answered as ::kroma::__private::Answer>::describe,
            }
        }
    }
}
