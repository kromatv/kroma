use super::backends::Backend;
use super::{Answer, Cue};
use crate::infra::llm::snippet;

/// The lines of `batch` in `target_lang` as one request to `backend` gave them,
/// `None` where the reply skipped a line.
pub(super) fn translate_batch(backend: &Backend, batch: &[Cue], target_lang: &str) -> Answer {
    let numbered: String = batch
        .iter()
        .enumerate()
        .map(|(i, c)| format!("{}. {}\n", i + 1, c.text.replace('\n', " ")))
        .collect();
    let system = format!(
        "You are a professional subtitle translator. Translate each numbered subtitle line into {target_lang}. \
         Output EXACTLY the same number of lines, each prefixed with its number and a period, and NOTHING else. \
         Preserve meaning and tone; keep proper nouns. Do not merge or split lines."
    );
    let max_tokens = ((batch.len() as u32) * 80 + 200).min(backend.token_cap);
    let reply = backend
        .client
        .complete(&system, &numbered, max_tokens)
        .map_err(|e| format!("LLM request failed: {e:#}"))?;
    let lines = read_reply(&reply, batch.len());
    let filled = lines.iter().flatten().count();
    // At least half the lines must parse, or the batch is treated as failed.
    if filled * 2 >= batch.len() {
        return Ok(lines);
    }
    Err(format!(
        "model reply did not match the numbered format ({filled}/{} lines parsed); reply began: {}",
        batch.len(),
        snippet(&reply),
    ))
}

fn read_reply(reply: &str, asked: usize) -> Vec<Option<String>> {
    let mut lines = vec![None; asked];
    for (number, text) in reply.lines().filter_map(|line| line.split_once('.')) {
        let text = text.trim();
        let place = number
            .trim()
            .parse()
            .ok()
            .and_then(|n: usize| n.checked_sub(1));
        if let Some(line) = place
            .and_then(|at| lines.get_mut(at))
            .filter(|_| !text.is_empty())
        {
            *line = Some(text.to_string());
        }
    }
    lines
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::subtitles::translate::test_support::{backend, cue};

    #[test]
    fn translate_batch_parses_numbered_reply() {
        let llm = backend("x", Ok("1. Bonjour\n2. Salut".to_string()));
        let batch = [cue("t0", "Hello"), cue("t1", "Hi")];
        let out = translate_batch(&llm, &batch, "French").unwrap();
        assert_eq!(
            out,
            vec![Some("Bonjour".to_string()), Some("Salut".to_string())]
        );
    }

    #[test]
    fn translate_batch_keeps_gap_as_none_when_mostly_parsed() {
        let llm = backend("x", Ok("1. Bonjour".to_string()));
        let batch = [cue("t0", "Hello"), cue("t1", "Hi")];
        let out = translate_batch(&llm, &batch, "French").unwrap();
        assert_eq!(out, vec![Some("Bonjour".to_string()), None]);
    }

    #[test]
    fn translate_batch_errors_when_reply_unparseable() {
        let llm = backend("x", Ok("1. Bonjour\ngarbage without numbers".to_string()));
        let batch = [
            cue("t0", "a"),
            cue("t1", "b"),
            cue("t2", "c"),
            cue("t3", "d"),
        ];
        let err = translate_batch(&llm, &batch, "French").unwrap_err();
        assert!(err.contains("numbered format"), "unexpected error: {err}");
    }

    #[test]
    fn translate_batch_propagates_llm_error() {
        let llm = backend("x", Err(()));
        let batch = [cue("t0", "Hello")];
        let err = translate_batch(&llm, &batch, "French").unwrap_err();
        assert!(
            err.contains("LLM request failed"),
            "unexpected error: {err}"
        );
    }

    #[test]
    fn translate_batch_ignores_out_of_range_line_numbers() {
        let llm = backend("x", Ok("0. Note\n1. Bonjour\n2.\n3. Stray".to_string()));
        let batch = [cue("t0", "Hello"), cue("t1", "Hi")];
        let out = translate_batch(&llm, &batch, "French").unwrap();
        assert_eq!(out, vec![Some("Bonjour".to_string()), None]);
    }

    #[test]
    fn a_model_that_numbers_every_line_one_has_translated_one_line() {
        let llm = backend("x", Ok("1. Bonjour\n1. Salut\n1. Au revoir".to_string()));
        let batch = ["Hello", "Hi", "Bye"].map(|text| cue("t", text));

        let refused = translate_batch(&llm, &batch, "French").unwrap_err();

        assert!(refused.contains("(1/3 lines parsed)"), "{refused}");
    }
}
