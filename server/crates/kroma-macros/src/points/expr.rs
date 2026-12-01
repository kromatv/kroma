#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) enum Expr {
    Scalar(Scalar),
    Named(String),
    Optional(Box<Expr>),
    List(Box<Expr>),
    Map(Box<Expr>),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Scalar {
    String,
    Bool,
    Number(&'static str),
    Json,
    Unit,
    Bytes,
}

const NUMBERS: [&str; 8] = ["u8", "u16", "u32", "u64", "i32", "i64", "f32", "f64"];
const WORDS: [(&str, Scalar); 5] = [
    ("string", Scalar::String),
    ("bool", Scalar::Bool),
    ("json", Scalar::Json),
    ("unit", Scalar::Unit),
    ("bytes", Scalar::Bytes),
];

impl Expr {
    pub(super) fn parse(text: &str) -> Result<Self, String> {
        let text = text.trim();
        if let Some(inner) = text.strip_suffix('?') {
            return match Self::parse(inner)? {
                Self::Optional(_) => Err(format!("`{text}` is optional twice")),
                inner => Ok(Self::Optional(Box::new(inner))),
            };
        }
        if let Some(inner) = text.strip_prefix('[').and_then(|t| t.strip_suffix(']')) {
            return Ok(Self::List(Box::new(Self::parse(inner)?)));
        }
        if let Some(inner) = text.strip_prefix('{').and_then(|t| t.strip_suffix('}')) {
            return Ok(Self::Map(Box::new(Self::parse(inner)?)));
        }
        Self::word(text)
    }

    fn word(text: &str) -> Result<Self, String> {
        let known = WORDS
            .into_iter()
            .find(|(word, _)| *word == text)
            .map(|(_, scalar)| scalar);
        let number = || {
            NUMBERS
                .into_iter()
                .find(|number| *number == text)
                .map(Scalar::Number)
        };
        match known.or_else(number) {
            Some(scalar) => Ok(Self::Scalar(scalar)),
            None => Self::named(text),
        }
    }

    fn named(text: &str) -> Result<Self, String> {
        if is_type_name(text) {
            return Ok(Self::Named(text.to_owned()));
        }
        Err(format!(
            "`{text}` is neither a type the grammar knows nor a type name"
        ))
    }

    pub(super) fn is_optional(&self) -> bool {
        matches!(self, Self::Optional(_))
    }

    pub(super) fn holds_unit_or_bytes(&self) -> bool {
        match self {
            Self::Scalar(scalar) => matches!(scalar, Scalar::Unit | Scalar::Bytes),
            Self::Named(_) => false,
            Self::Optional(inner) | Self::List(inner) | Self::Map(inner) => {
                inner.holds_unit_or_bytes()
            }
        }
    }

    pub(super) fn names(&self) -> Vec<&str> {
        match self {
            Self::Scalar(_) => Vec::new(),
            Self::Named(name) => vec![name.as_str()],
            Self::Optional(inner) | Self::List(inner) | Self::Map(inner) => inner.names(),
        }
    }

    pub(super) fn rust(&self, scope: &str) -> String {
        match self {
            Self::Scalar(scalar) => scalar.rust().to_owned(),
            Self::Named(name) => format!("{scope}{name}"),
            Self::Optional(inner) => format!("::core::option::Option<{}>", inner.rust(scope)),
            Self::List(inner) => format!("::std::vec::Vec<{}>", inner.rust(scope)),
            Self::Map(inner) => format!(
                "::std::collections::BTreeMap<::std::string::String, {}>",
                inner.rust(scope)
            ),
        }
    }
}

impl Scalar {
    fn rust(self) -> &'static str {
        match self {
            Self::String => "::std::string::String",
            Self::Bool => "bool",
            Self::Number(number) => number,
            Self::Json => "::kroma::serde_json::Value",
            Self::Unit => "()",
            Self::Bytes => "::std::vec::Vec<u8>",
        }
    }
}

pub(super) fn is_type_name(text: &str) -> bool {
    let mut chars = text.chars();
    chars.next().is_some_and(|first| first.is_ascii_uppercase())
        && chars.all(|c| c.is_ascii_alphanumeric())
}
