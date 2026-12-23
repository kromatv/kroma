pub(super) type Words<T> = [(T, &'static [&'static str])];

pub(super) fn meaning_of<T: Copy>(words: &Words<T>, token: &str) -> Option<T> {
    words
        .iter()
        .find(|(_, spellings)| spellings.contains(&token))
        .map(|(meaning, _)| *meaning)
}
