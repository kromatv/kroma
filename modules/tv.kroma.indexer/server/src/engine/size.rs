/// Parse a human size (`1.5 GB`, `700 MiB`, `1,024 KB`, `1,5 Go`, a bare byte
/// count) to bytes. The first number and the unit right after it are read and
/// anything that follows is ignored, because a size cell often carries more
/// (`1.4 GB<span>812</span>` reads as `1.4 GB812`). A comma or a space
/// followed by exactly three digits groups thousands; any other comma is a
/// decimal point, and a number followed by another number is no size.
pub fn parse_size(s: &str) -> Option<u64> {
    let (value, unit) = number_and_unit(s)?;
    Some((value * multiplier(&unit)?) as u64)
}

fn number_and_unit(s: &str) -> Option<(f64, String)> {
    let digit = s.find(|c: char| c.is_ascii_digit())?;
    let start = digit - usize::from(s[..digit].ends_with('.'));
    let rest = &s[start..];
    let end = number_end(rest);
    let number: String = rest[..end].chars().filter(|c| !c.is_whitespace()).collect();
    let after = rest[end..].trim_start();
    if after.starts_with(|c: char| c.is_ascii_digit()) {
        return None;
    }
    let unit: String = after.chars().take_while(|c| c.is_alphabetic()).collect();
    Some((decimal(&number)?, unit.to_uppercase()))
}

fn number_end(rest: &str) -> usize {
    rest.char_indices()
        .find(|&(at, c)| !in_number(c, &rest[at + c.len_utf8()..]))
        .map_or(rest.len(), |(at, _)| at)
}

fn in_number(c: char, after: &str) -> bool {
    let digits = after.chars().take_while(char::is_ascii_digit).count();
    c.is_ascii_digit() || c == '.' || c == ',' || (c.is_whitespace() && digits == 3)
}

fn decimal(number: &str) -> Option<f64> {
    let cleaned = match (number.rfind('.'), number.rfind(',')) {
        (Some(dot), Some(comma)) if comma > dot => number.replace('.', "").replace(',', "."),
        (Some(_), Some(_)) => number.replace(',', ""),
        (None, Some(comma)) if number.len() - comma == 4 => number.replace(',', ""),
        (None, Some(_)) => number.replace(',', "."),
        _ => number.to_string(),
    };
    cleaned.parse().ok()
}

fn multiplier(unit: &str) -> Option<f64> {
    let power = match unit {
        "" | "B" | "BYTE" | "BYTES" | "O" | "OCTETS" => 0,
        "K" | "KB" | "KIB" | "KO" | "KIO" => 1,
        "M" | "MB" | "MIB" | "MO" | "MIO" => 2,
        "G" | "GB" | "GIB" | "GO" | "GIO" => 3,
        "T" | "TB" | "TIB" | "TO" | "TIO" => 4,
        _ => return None,
    };
    Some(1024.0_f64.powi(power))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn size_parsing() {
        assert_eq!(parse_size("1.5 GB"), Some(1_610_612_736));
        assert_eq!(parse_size("700 MB"), Some(734_003_200));
        assert_eq!(parse_size("1,024 KB"), Some(1_048_576));
        assert_eq!(parse_size("2048"), Some(2048));
    }

    #[test]
    fn size_parsing_units_and_edge_cases() {
        assert_eq!(parse_size("1 TB"), Some(1_099_511_627_776));
        assert_eq!(parse_size("512 MiB"), Some(536_870_912));
        // Bare single-letter unit.
        assert_eq!(parse_size("3G"), Some(3_221_225_472));
        assert_eq!(parse_size("0"), Some(0));
        // Unknown unit and a value with no leading number are rejected.
        assert_eq!(parse_size("1.5 XB"), None);
        assert_eq!(parse_size("abc"), None);
    }

    #[test]
    fn a_size_cell_that_also_carries_a_count_reads_as_its_size() {
        assert_eq!(parse_size("1.4 GB812"), Some(1_503_238_553));
        assert_eq!(parse_size("700 MB 40"), Some(734_003_200));
    }

    #[test]
    fn a_size_written_the_french_way_reads_as_the_same_bytes() {
        assert_eq!(parse_size("1,5 Go"), Some(1_610_612_736));
        assert_eq!(parse_size("700 Mo"), Some(734_003_200));
        assert_eq!(parse_size("1.234,5 Mio"), Some(1_294_467_072));
        assert_eq!(parse_size("1,5\u{a0}GB"), Some(1_610_612_736));
    }

    #[test]
    fn a_comma_groups_thousands_only_before_three_digits() {
        assert_eq!(parse_size("1,234,567"), Some(1_234_567));
        assert_eq!(parse_size("1,234.5 MB"), Some(1_294_467_072));
        assert_eq!(parse_size("2,25 GB"), Some(2_415_919_104));
    }

    #[test]
    fn a_space_between_digit_groups_groups_thousands() {
        assert_eq!(parse_size("1 234,5 Mo"), Some(1_294_467_072));
        assert_eq!(parse_size("1\u{a0}234,5 Mo"), Some(1_294_467_072));
        assert_eq!(parse_size("1 234 567"), Some(1_234_567));
    }

    #[test]
    fn a_number_followed_by_another_number_is_no_size() {
        assert_eq!(parse_size("12 34 GB"), None);
        assert_eq!(parse_size("2048 40"), None);
    }

    #[test]
    fn a_size_that_starts_at_its_decimal_point_keeps_it() {
        assert_eq!(parse_size(".5 GB"), Some(536_870_912));
    }

    #[test]
    fn a_cell_with_no_size_in_it_is_no_size() {
        assert_eq!(parse_size("-"), None);
        assert_eq!(parse_size(""), None);
        assert_eq!(parse_size("N/A"), None);
    }
}
