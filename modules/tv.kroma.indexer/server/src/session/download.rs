use anyhow::{bail, Context as _, Result};

use scraper::ElementRef;

use crate::definition::Download;
use crate::selector;
use crate::{engine, template, DownloadTarget, Release};

use super::Session;

impl Session {
    /// Turn a search result into something grabbable: its magnet if present,
    /// else the `.torrent` link, else by fetching the details page and applying
    /// the definition's `download` selectors / infohash rule.
    pub fn resolve_download(&self, release: &Release) -> Result<DownloadTarget> {
        if let Some(magnet) = &release.magnet {
            return Ok(DownloadTarget::Magnet(magnet.clone()));
        }
        match (&self.def.download, &release.link) {
            (Some(rule), _) => self.download_from_details(rule, release),
            (None, Some(link)) => Ok(classify_target(link)),
            (None, None) => bail!("release has no magnet, link, or download rule"),
        }
    }

    fn download_from_details(&self, rule: &Download, release: &Release) -> Result<DownloadTarget> {
        let details = release
            .details_url
            .as_ref()
            .or(release.link.as_ref())
            .context("no details page to resolve the download from")?;
        let page = selector::parse_document(&self.get_text(details, &[])?);
        let root = page.root_element();
        self.download_from_selectors(rule, root)
            .or_else(|| download_from_infohash(rule, root, &release.title))
            .context("download selectors matched nothing on the details page")
    }

    fn download_from_selectors(&self, rule: &Download, root: ElementRef) -> Option<DownloadTarget> {
        let ctx = self.ctx();
        let link = rule
            .selectors
            .iter()
            .filter_map(|wanted| {
                let css = template::render(wanted.selector.as_ref()?, &ctx);
                let el = selector::select_first(root, &css)?;
                Some(selector::element_value(el, wanted.attribute.as_deref()))
            })
            .find(|value| !value.is_empty())?;
        Some(classify_target(&engine::join_url(
            &self.rendered_base(),
            &link,
        )))
    }
}

fn download_from_infohash(
    rule: &Download,
    root: ElementRef,
    title: &str,
) -> Option<DownloadTarget> {
    let infohash = rule.infohash.as_ref()?;
    let css = infohash
        .hash
        .as_ref()
        .and_then(|hash| hash.selector.as_ref())
        .or(infohash.selector.as_ref())?;
    let el = selector::select_first(root, css)?;
    let hash = selector::element_value(el, infohash.attribute.as_deref());
    (!hash.is_empty()).then(|| DownloadTarget::Magnet(engine::magnet_link(&hash, title)))
}

fn classify_target(url: &str) -> DownloadTarget {
    if url.starts_with("magnet:") {
        DownloadTarget::Magnet(url.to_string())
    } else {
        DownloadTarget::TorrentUrl(url.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classify_download_target() {
        assert_eq!(
            classify_target("magnet:?xt=1"),
            DownloadTarget::Magnet("magnet:?xt=1".into())
        );
        assert_eq!(
            classify_target("https://x/t.torrent"),
            DownloadTarget::TorrentUrl("https://x/t.torrent".into())
        );
    }
}
