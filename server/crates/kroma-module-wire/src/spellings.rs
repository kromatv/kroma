/// Writes `as_str` and `parse` for a fieldless enum from one table of its
/// variants and the spelling each one travels as, so the two cannot drift
/// apart. Both methods are `pub`; name a visibility for each after the enum to
/// change that.
///
/// ```
/// #[derive(Debug, Clone, Copy, PartialEq, Eq)]
/// pub enum Urgency {
///     Low,
///     High,
/// }
///
/// kroma_module_wire::spellings! {
///     Urgency {
///         Low => "low",
///         High => "high",
///     }
/// }
///
/// assert_eq!(Urgency::High.as_str(), "high");
/// assert_eq!(Urgency::parse("low"), Some(Urgency::Low));
/// assert_eq!(Urgency::parse("urgent"), None);
/// ```
///
/// `Urgency: as_str, pub parse { ... }` keeps `as_str` private to its module.
#[macro_export]
macro_rules! spellings {
    ($enum:ident { $($variant:ident => $spelling:literal),+ $(,)? }) => {
        $crate::spellings! { $enum: pub as_str, pub parse { $($variant => $spelling),+ } }
    };
    (
        $enum:ident: $as_str_vis:vis as_str, $parse_vis:vis parse
        { $($variant:ident => $spelling:literal),+ $(,)? }
    ) => {
        impl $enum {
            $as_str_vis fn as_str(self) -> &'static str {
                match self {
                    $(Self::$variant => $spelling,)+
                }
            }

            $parse_vis fn parse(spelling: &str) -> ::core::option::Option<Self> {
                match spelling {
                    $($spelling => ::core::option::Option::Some(Self::$variant),)+
                    _ => ::core::option::Option::None,
                }
            }
        }
    };
}

#[cfg(test)]
mod tests {
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    enum Signal {
        Green,
        RedAmber,
    }

    crate::spellings! {
        Signal {
            Green => "green",
            RedAmber => "red_amber",
        }
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    enum Curve {
        P256,
        Ed25519,
    }

    crate::spellings! {
        Curve: as_str, pub(crate) parse {
            P256 => "P-256",
            Ed25519 => "Ed25519",
        }
    }

    #[test]
    fn every_variant_reads_back_from_its_spelling() {
        for signal in [Signal::Green, Signal::RedAmber] {
            assert_eq!(Signal::parse(signal.as_str()), Some(signal));
        }
    }

    #[test]
    fn a_variant_is_spelled_as_its_table_says() {
        assert_eq!(Signal::RedAmber.as_str(), "red_amber");
    }

    #[test]
    fn a_spelling_outside_the_table_reads_as_nothing() {
        assert_eq!(Signal::parse("RedAmber"), None);
    }

    #[test]
    fn named_visibilities_write_the_same_pair() {
        for curve in [Curve::P256, Curve::Ed25519] {
            assert_eq!(Curve::parse(curve.as_str()), Some(curve));
        }
    }
}
