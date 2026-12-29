const NAMED: [(&str, char); 3] = [("Bold", 'b'), ("Italic", 'i'), ("Underline", 'u')];

/// The styles a track of ASS names, each with what its text is: bold, italic or
/// underlined.
#[derive(Default)]
pub struct Styles(Vec<(String, Vec<char>)>);

impl Styles {
    pub(super) fn read(config: &str) -> Self {
        let mut names: Vec<&str> = Vec::new();
        let mut styles = Vec::new();
        for line in config
            .lines()
            .map(str::trim)
            .skip_while(|line| !is_the_section(line))
            .skip(1)
        {
            if line.starts_with('[') {
                break;
            }
            if let Some(format) = line.strip_prefix("Format:") {
                names = format.split(',').map(str::trim).collect();
            }
            if let Some(style) = line.strip_prefix("Style:") {
                styles.extend(told(&names, style));
            }
        }
        Self(styles)
    }

    pub(super) fn of(&self, name: &str) -> &[char] {
        let is_named = |(style, _): &&(String, Vec<char>)| style == name.trim_start_matches('*');
        self.0.iter().find(is_named).map_or(&[], |(_, tags)| tags)
    }
}

fn is_the_section(line: &str) -> bool {
    line.to_ascii_lowercase().ends_with("styles]")
}

fn told(names: &[&str], style: &str) -> Option<(String, Vec<char>)> {
    let values: Vec<&str> = style.split(',').map(str::trim).collect();
    let value = |of: &str| {
        let at = names
            .iter()
            .position(|name| name.eq_ignore_ascii_case(of))?;
        values.get(at).copied()
    };
    let is_on = |of: &str| value(of).is_some_and(|value| value.parse() != Ok(0));
    let tags = NAMED
        .iter()
        .filter(|(name, _)| is_on(name))
        .map(|(_, tag)| *tag);
    Some((
        value("Name")?.trim_start_matches('*').to_owned(),
        tags.collect(),
    ))
}

#[cfg(test)]
mod tests;
