use std::fmt;

/// Why a call to a point brought no answer: no running module answers it, the
/// one answering does not serve the method, it refused in its own words, it
/// could not be reached, or its answer is not what the contract says.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Unanswered {
    Absent { point: &'static str },
    Unserved { method: &'static str },
    Refused(String),
    Unreachable(String),
    Unreadable(String),
}

impl fmt::Display for Unanswered {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Absent { point } => write!(f, "no module answers {point}"),
            Self::Unserved { method } => write!(f, "the module answering does not serve {method}"),
            Self::Refused(why) => write!(f, "refused: {why}"),
            Self::Unreachable(why) => write!(f, "unreachable: {why}"),
            Self::Unreadable(why) => write!(f, "unreadable answer: {why}"),
        }
    }
}

impl std::error::Error for Unanswered {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_reason_reads_as_a_sentence_naming_what_went_unanswered() {
        let reasons = [
            Unanswered::Absent { point: "embedder" },
            Unanswered::Unserved { method: "meta" },
            Unanswered::Refused("no key".into()),
            Unanswered::Unreachable("reset".into()),
            Unanswered::Unreadable("not JSON".into()),
        ];

        let read: Vec<String> = reasons.iter().map(ToString::to_string).collect();

        assert_eq!(
            read,
            [
                "no module answers embedder",
                "the module answering does not serve meta",
                "refused: no key",
                "unreachable: reset",
                "unreadable answer: not JSON",
            ]
        );
    }
}
