use anyhow::{bail, Result};
use quick_xml::events::{BytesStart, Event};
use quick_xml::Reader;

use super::attributes;
use crate::Caps;

/// Parse a `t=caps` document into the supported-parameter flags.
pub fn parse_caps(xml: &[u8]) -> Result<Caps> {
    let mut reader = Reader::from_reader(xml);
    reader.config_mut().trim_text(true);
    let mut caps = Caps::default();
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf)? {
            Event::Start(e) | Event::Empty(e) => read_element(&e, &mut caps)?,
            Event::Eof => return Ok(caps),
            _ => {}
        }
        buf.clear();
    }
}

fn read_element(e: &BytesStart, caps: &mut Caps) -> Result<()> {
    let element = e.local_name().as_ref().to_string();
    let mut supported = String::new();
    for attribute in attributes(e) {
        let (name, value) = attribute?;
        match (element.as_str(), name.as_str()) {
            (_, "supportedParams") => supported = value,
            ("server", "title") => caps.server_title = Some(value),
            ("error", "code") => bail!("torznab error {value}"),
            _ => {}
        }
    }
    read_supported(caps, &element, &supported);
    Ok(())
}

fn read_supported(caps: &mut Caps, element: &str, supported: &str) {
    let takes = |param: &str| supported.split(',').any(|taken| taken.trim() == param);
    match element {
        "movie-search" => {
            caps.search_tmdb = takes("tmdbid");
            caps.search_imdb = takes("imdbid");
        }
        "tv-search" => {
            caps.tv_search_tmdb = takes("tmdbid");
            caps.tv_search_season = takes("season");
        }
        _ => {}
    }
}
