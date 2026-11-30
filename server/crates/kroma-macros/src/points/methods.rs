use super::file::{Answers, Envelope, Example, MethodDef, Point};
use super::names::{pascal, snake};
use super::types::doc_attr;

const UNANSWERED: &str = "::kroma::point::Unanswered";
const HOST: &str = "host: &(impl ::kroma::point::Hosted + ?::core::marker::Sized)";

pub(super) fn emit(point: &Point, definer: &str) -> String {
    let wire = match definer {
        "core" => point.name.clone(),
        definer => format!("{definer}/{}", point.name),
    };
    let body = [
        contract(point, &wire),
        markers(point),
        provider(point),
        provide(point),
        peer(point),
    ]
    .concat();
    let doc = doc_attr(point.doc.as_deref(), "");
    format!("{doc}pub mod {} {{\n{body}}}\n", snake(&point.name))
}

fn contract(point: &Point, wire: &str) -> String {
    let infos: String = point
        .methods
        .iter()
        .map(|m| {
            format!(
                "            ::kroma::point::MethodInfo::of::<method::{}>(),\n",
                pascal(&m.name)
            )
        })
        .collect();
    format!(
        "pub const POINT: &str = {wire:?};\n\n\
         #[doc = \"`{wire}`, as the type its methods and peers are generic over.\"]\n\
         #[derive(::core::fmt::Debug, ::core::clone::Clone, ::core::marker::Copy)]\n\
         pub struct Point;\n\n\
         impl ::kroma::point::Contract for Point {{\n    \
         const POINT: &'static str = POINT;\n    \
         const VERSION: u32 = {version};\n    \
         const REVISION: u32 = {revision};\n\n    \
         fn methods() -> &'static [::kroma::point::MethodInfo] {{\n        \
         const METHODS: &[::kroma::point::MethodInfo] = &[\n{infos}        ];\n        \
         METHODS\n    }}\n}}\n\n",
        version = point.version,
        revision = point.revision,
    )
}

fn markers(point: &Point) -> String {
    let markers: String = point.methods.iter().map(marker).collect();
    format!(
        "#[doc = \"One type per method, naming it to `Peer::call` and the conformance suite.\"]\npub mod method {{\n{markers}}}\n\n"
    )
}

fn marker(method: &MethodDef) -> String {
    let name = pascal(&method.name);
    let envelope = match method.envelope {
        Envelope::Result => "ResultEnvelope",
        Envelope::Bare => "BareEnvelope",
        Envelope::Bytes => "BytesEnvelope",
    };
    format!(
        "{doc}#[derive(::core::fmt::Debug, ::core::clone::Clone, ::core::marker::Copy)]\n\
         pub struct {name};\n\n\
         impl ::kroma::point::Method for {name} {{\n    \
         type Contract = super::Point;\n    \
         type Ask = {ask};\n    \
         type Answer = {answer};\n    \
         type Envelope = ::kroma::point::{envelope};\n{consts}}}\n\n",
        doc = doc_attr(method.doc.as_deref(), ""),
        consts = consts(method),
        ask = ask_type(method, "super::super::"),
        answer = method.answer.rust("super::super::"),
    )
}

fn consts(method: &MethodDef) -> String {
    let mut consts = format!("    const NAME: &'static str = {:?};\n", method.name);
    if method.optional {
        consts += "    const OPTIONAL: bool = true;\n";
    }
    if let Some(bytes) = method.ask_bytes {
        consts += &format!("    const ASK_BYTES: usize = {bytes};\n");
    }
    if let Some(seconds) = method.seconds {
        consts += &format!("    const SECONDS: u32 = {seconds};\n");
    }
    if !method.examples.is_empty() {
        consts += &examples(&method.examples);
    }
    consts
}

fn examples(examples: &[Example]) -> String {
    let text = |json: &Option<String>| match json {
        Some(json) => format!("::core::option::Option::Some({json:?})"),
        None => "::core::option::Option::None".to_owned(),
    };
    let list: String = examples
        .iter()
        .map(|e| {
            format!(
                "        ::kroma::point::Example {{ ask: {}, answer: {} }},\n",
                text(&e.ask),
                text(&e.answer)
            )
        })
        .collect();
    format!("    const EXAMPLES: &'static [::kroma::point::Example] = &[\n{list}    ];\n")
}

fn ask_type(method: &MethodDef, scope: &str) -> String {
    method
        .ask
        .as_ref()
        .map_or_else(|| "::kroma::point::Empty".to_owned(), |ask| ask.rust(scope))
}

fn provider(point: &Point) -> String {
    let methods: String = point.methods.iter().map(provider_method).collect();
    format!(
        "#[doc = \"What a module answering this point implements: one method per contract method.\"]\n\
         pub trait Provider: ::core::marker::Send + ::core::marker::Sync + 'static {{\n{methods}}}\n\n"
    )
}

fn provider_method(method: &MethodDef) -> String {
    let unused = if method.optional { "_" } else { "" };
    let ask = match &method.ask {
        Some(ask) => format!(", {unused}ask: {}", ask.rust("super::")),
        None => String::new(),
    };
    let signature = format!(
        "fn {}(&self, {unused}ctx: ::kroma::Ctx{ask}) -> impl ::core::future::Future<Output = ::kroma::Result<{}>> + ::core::marker::Send",
        snake(&method.name),
        method.answer.rust("super::"),
    );
    let body = match method.optional {
        true => {
            " {\n        async { ::core::result::Result::Err(::kroma::point::unserved()) }\n    }\n"
        }
        false => ";\n",
    };
    format!(
        "{}    {signature}{body}",
        doc_attr(method.doc.as_deref(), "    ")
    )
}

fn provide(point: &Point) -> String {
    let answers: String = point.methods.iter().map(answer).collect();
    format!(
        "#[doc = \"The `/_port` routes answering this point with `provider`.\"]\n\
         pub fn provide(provider: impl Provider) -> ::kroma::Router {{\n    \
         let provider = ::std::sync::Arc::new(provider);\n    \
         ::kroma::point::Routes::<Point>::new()\n{answers}        .into_router()\n}}\n\n"
    )
}

fn answer(method: &MethodDef) -> String {
    let (params, call) = match method.ask {
        Some(_) => ("ctx, ask", "ctx, ask"),
        None => ("ctx, _ask", "ctx"),
    };
    format!(
        "        .answer::<method::{marker}, _, _>({{\n            \
         let provider = ::std::sync::Arc::clone(&provider);\n            \
         move |{params}| {{\n                \
         let provider = ::std::sync::Arc::clone(&provider);\n                \
         async move {{ provider.{name}({call}).await }}\n            }}\n        }})\n",
        marker = pascal(&method.name),
        name = snake(&method.name),
    )
}

fn peer(point: &Point) -> String {
    let constructors: String = constructors(point.answers)
        .iter()
        .map(constructor)
        .collect();
    let calls: String = point.methods.iter().map(peer_method).collect();
    format!(
        "#[doc = \"A module answering this point, called through the host, one blocking call per method.\"]\n\
         #[derive(::core::fmt::Debug, ::core::clone::Clone)]\n\
         pub struct Peer(::kroma::point::Peer<Point>);\n\n\
         impl Peer {{\n{constructors}{calls}}}\n\n\
         impl ::core::ops::Deref for Peer {{\n    \
         type Target = ::kroma::point::Peer<Point>;\n\n    \
         fn deref(&self) -> &Self::Target {{\n        &self.0\n    }}\n}}\n"
    )
}

struct Constructor {
    name: &'static str,
    doc: &'static str,
    by: Option<&'static str>,
}

const ONE: Constructor = Constructor {
    name: "one",
    doc: "The module answering this point.",
    by: None,
};
const NAMED: Constructor = Constructor {
    name: "named",
    doc: "The contribution answering this point under `id`.",
    by: Some("id"),
};
const ALL: Constructor = Constructor {
    name: "all",
    doc: "Every contribution answering this point.",
    by: None,
};
const MODULE: Constructor = Constructor {
    name: "module",
    doc: "This point as the module `module` answers it.",
    by: Some("module"),
};

fn constructors(answers: Answers) -> &'static [Constructor] {
    match answers {
        Answers::One => &[ONE, MODULE],
        Answers::Named => &[NAMED, ALL, MODULE],
        Answers::Every => &[ALL, MODULE],
    }
}

fn constructor(constructor: &Constructor) -> String {
    let Constructor { name, doc, by } = constructor;
    let (params, args) = match by {
        Some(by) => (format!("{HOST}, {by}: &str"), format!("host, {by}")),
        None => (HOST.to_owned(), "host".to_owned()),
    };
    let (out, wrap) = match *name {
        "all" => (
            "::std::vec::Vec<Self>".to_owned(),
            ".into_iter().map(Self).collect()",
        ),
        _ => (
            format!("::core::result::Result<Self, {UNANSWERED}>"),
            ".map(Self)",
        ),
    };
    format!(
        "    #[doc = {doc:?}]\n    pub fn {name}({params}) -> {out} {{\n        \
         ::kroma::point::Peers::<Point>::{name}({args}){wrap}\n    }}\n\n"
    )
}

fn peer_method(method: &MethodDef) -> String {
    let marker = pascal(&method.name);
    let (param, arg) = match &method.ask {
        Some(ask) => (format!(", ask: &{}", ask.rust("super::")), "ask"),
        None => (String::new(), "&::kroma::point::Empty"),
    };
    let answer = method.answer.rust("super::");
    format!(
        "{doc}    pub fn {name}(&self{param}) -> ::core::result::Result<{answer}, {UNANSWERED}> {{\n        \
         self.0.call::<method::{marker}>({arg})\n    }}\n\n",
        doc = doc_attr(method.doc.as_deref(), "    "),
        name = snake(&method.name),
    )
}
