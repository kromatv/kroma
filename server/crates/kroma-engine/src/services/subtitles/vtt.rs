/// Normalize text to WebVTT (SRT timestamps `,`→`.` + header); a body already
/// starting with `WEBVTT` is passed through.
pub fn to_vtt(raw: &str) -> String {
    let text = raw.trim_start_matches('\u{feff}');
    if text.trim_start().starts_with("WEBVTT") {
        return text.to_string();
    }
    let mut out = String::with_capacity(text.len() + 16);
    out.push_str("WEBVTT\n\n");
    for line in text.lines() {
        if line.contains("-->") {
            out.push_str(&line.replace(',', "."));
        } else {
            out.push_str(line);
        }
        out.push('\n');
    }
    out
}

#[cfg(test)]
mod tests;
