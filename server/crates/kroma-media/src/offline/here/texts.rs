use std::fs;
use std::path::PathBuf;

use kroma_primitives::language::three_letter_code;
use kv1::Text;

use super::super::recipe::Subtitle;
use super::super::webvtt;

/// The streams of the source whose WebVTT is not there, with where it goes.
pub(super) fn unread(subtitles: &[Subtitle]) -> Vec<(usize, PathBuf)> {
    let missing = subtitles.iter().filter_map(|subtitle| match subtitle {
        Subtitle::Stream { index, webvtt, .. } if !webvtt.is_file() => Some((*index, webvtt.clone())),
        _ => None,
    });
    missing.collect()
}

/// The lines of each of `subtitles`, or `None` while those of a stream are still to
/// be read out of the source. The `silent` ones hold none.
pub(super) fn texts(subtitles: &[Subtitle], silent: &[usize]) -> Option<Vec<Text>> {
    subtitles.iter().map(|subtitle| text(subtitle, silent)).collect()
}

fn text(subtitle: &Subtitle, silent: &[usize]) -> Option<Text> {
    let (language, webvtt) = match subtitle {
        Subtitle::Stream { language, webvtt, .. } => (language, webvtt),
        Subtitle::File { language, path } => (language, path),
    };
    let lines = match (fs::read(webvtt), subtitle) {
        (Ok(read), _) => webvtt::lines(&String::from_utf8_lossy(&read)),
        (Err(_), Subtitle::Stream { index, .. }) if !silent.contains(index) => return None,
        _ => Vec::new(),
    };
    let language = language.as_deref().and_then(three_letter_code).map(str::to_owned);
    Some(Text { language, lines })
}

#[cfg(test)]
mod tests {
    use super::*;

    const HELLO: &str = "WEBVTT\n\n00:00.500 --> 00:01.500\nHello\n";

    fn stream(index: usize, webvtt: PathBuf) -> Subtitle {
        Subtitle::Stream { index, language: Some("fr".to_owned()), webvtt }
    }

    #[test]
    fn a_stream_not_read_out_yet_holds_the_others_back_unless_it_has_no_line() {
        let dir = kroma_testing::temp_dir("offline-texts");
        let [read, missing] = ["read.vtt", "missing.vtt"].map(|name| dir.path().join(name));
        fs::write(&read, HELLO).unwrap();
        let subtitles = [stream(0, read), stream(4, missing.clone())];

        let said = texts(&subtitles, &[4]).unwrap();

        assert_eq!(unread(&subtitles), [(4, missing)]);
        assert_eq!(texts(&subtitles, &[]), None);
        assert_eq!([said[0].lines.len(), said[1].lines.len()], [1, 0]);
        assert_eq!(said[1].language.as_deref(), Some("fre"));
    }

    #[test]
    fn a_file_that_went_away_leaves_its_place_without_a_line() {
        let gone = Subtitle::File { path: PathBuf::from("/gone.vtt"), language: None };

        let said = texts(std::slice::from_ref(&gone), &[]).unwrap();

        assert_eq!(said, [Text::default()]);
        assert!(unread(&[gone]).is_empty());
    }
}
