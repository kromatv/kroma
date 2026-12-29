use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use super::super::covered::Answer;

/// What a player asks for in parts, one after the other. Ten seconds of 4K are too
/// much to keep more than one of for each player.
#[derive(Default)]
pub(in crate::hls) struct InParts(Mutex<Option<(Whole, Arc<Vec<u8>>)>>);

/// What parts are taken out of: a segment, or what it holds past the prelude, as
/// `answer` gives it.
#[derive(Clone, Debug, PartialEq)]
pub(in crate::hls) struct Whole {
    pub(in crate::hls) segment: u64,
    pub(in crate::hls) is_rest: bool,
    pub(in crate::hls) answer: Option<Answer>,
}

impl InParts {
    /// The bytes of `whole`, unless another was kept since.
    pub(in crate::hls) fn kept(&self, whole: &Whole) -> Option<Arc<Vec<u8>>> {
        let held = self.held();
        held.as_ref().filter(|(of, _)| of == whole).map(|(_, bytes)| bytes.clone())
    }

    /// Keeps the `bytes` of `whole` for its next part, in place of any other.
    pub(in crate::hls) fn keep(&self, whole: Whole, bytes: &Arc<Vec<u8>>) {
        *self.held() = Some((whole, bytes.clone()));
    }

    pub(in crate::hls) fn let_go(&self) {
        *self.held() = None;
    }

    fn held(&self) -> MutexGuard<'_, Option<(Whole, Arc<Vec<u8>>)>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WHOLE: Whole = Whole { segment: 1, is_rest: false, answer: None };

    fn kept(whole: Whole) -> (InParts, Arc<Vec<u8>>) {
        let (in_parts, bytes) = (InParts::default(), Arc::new(vec![7; 16]));
        in_parts.keep(whole, &bytes);
        (in_parts, bytes)
    }

    #[test]
    fn what_is_given_in_parts_is_kept_for_the_next_one() {
        let (in_parts, bytes) = kept(WHOLE);

        assert_eq!(in_parts.kept(&WHOLE), Some(bytes));
    }

    #[test]
    fn a_segment_is_kept_in_place_of_the_one_before_it() {
        let (in_parts, bytes) = kept(Whole { segment: 0, ..WHOLE });

        in_parts.keep(WHOLE, &bytes);

        assert_eq!(in_parts.kept(&Whole { segment: 0, ..WHOLE }), None);
        assert_eq!(in_parts.kept(&WHOLE), Some(bytes));
    }

    #[test]
    fn a_segment_is_not_what_it_holds_past_the_prelude() {
        let (in_parts, _) = kept(WHOLE);

        assert_eq!(in_parts.kept(&Whole { is_rest: true, ..WHOLE }), None);
    }

    #[test]
    fn nothing_is_kept_once_it_is_let_go() {
        let (in_parts, _) = kept(WHOLE);

        in_parts.let_go();

        assert_eq!(in_parts.kept(&WHOLE), None);
    }
}
