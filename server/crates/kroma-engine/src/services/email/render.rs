//! Every word of an account email, rendered here in the recipient's language
//! from the shared catalogs into the skeleton under `packages/core/assets/email/`.
//! The logo rides inside the message as a CID inline part: no asset is hosted.

use crate::i18n;

use super::EmailKind;

const SKELETON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../packages/core/assets/email/reset.template.html"
));
const FRAGMENT_LOGO: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../packages/core/assets/email/fragments/logo.template.html"
));
const FRAGMENT_CODE_NOTE: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../packages/core/assets/email/fragments/code-note.template.html"
));
const FRAGMENT_ADDRESS_NOTE: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../packages/core/assets/email/fragments/address-note.template.html"
));
pub(super) const LOGO_PNG: &[u8] = include_bytes!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../packages/core/assets/email/logo.png"
));

const APP_LINK: &str = "https://open.kroma.tv/#";
const HIGHLIGHT: &str = "#F4F3F0";
const ACCENT: &str = "#F4B642";

/// The Content-ID the skeleton's `<img src="cid:…">` references.
pub(super) const LOGO_CID: &str = "logo";

/// The words of the email, fully rendered in the recipient's language.
pub struct ResetStrings {
    pub subject: String,
    pub text: String,
    pub preheader: String,
    pub heading: String,
    /// Keeps the literal `{name}` token: the renderer substitutes it with the
    /// styled, escaped server name.
    pub intro: String,
    pub button_label: String,
    /// Where the button leads: the page itself, or the link that opens it in
    /// the KROMA app.
    pub link: String,
    /// Introduces the page's own address when the button leads elsewhere.
    pub address_note: String,
    /// Keeps the literal `{code}` token, substituted with the styled code label.
    pub code_note: String,
    pub code_label: String,
    pub footer: String,
}

fn catalog(kind: EmailKind) -> (&'static str, bool) {
    match kind {
        EmailKind::Reset => ("email.reset", true),
        EmailKind::Verify => ("email.verify", false),
        EmailKind::Activate => ("email.activate", false),
        EmailKind::Invite => ("email.invite", false),
    }
}

fn link_to(kind: EmailKind, page: &str) -> String {
    match (kind, page.strip_prefix("https://")) {
        (EmailKind::Invite, Some(rest)) => format!("{APP_LINK}{rest}"),
        _ => page.to_string(),
    }
}

fn written_out(link: &str, address_note: &str, page: &str) -> String {
    if address_note.is_empty() {
        return link.to_string();
    }
    format!("{link}\n\n{address_note}\n{page}")
}

/// `url` is the page of the server the email is about. An invitation leads to
/// it through the KROMA app, and names it too for whoever cannot open that
/// link. A page without https is on a home network, maybe with no internet, so
/// its link stays direct.
pub fn render_strings(
    kind: EmailKind,
    locale: &str,
    server_name: &str,
    url: &str,
) -> ResetStrings {
    let (prefix, coded) = catalog(kind);
    let t = |key: &str, vars: &[(&str, &str)]| i18n::t(locale, &format!("{prefix}.{key}"), vars);
    let only = |shown: bool, key: &str| if shown { t(key, &[]) } else { String::new() };
    let name = ("name", server_name);
    let link = link_to(kind, url);
    let address_note = only(link != url, "addressNote");
    let written = written_out(&link, &address_note, url);
    ResetStrings {
        subject: t("subject", &[name]),
        text: t("text", &[name, ("url", &written)]),
        preheader: t("preheader", &[name]),
        heading: t("heading", &[]),
        intro: t("intro", &[]),
        button_label: t("button", &[]),
        code_note: only(coded, "codeNote"),
        code_label: only(coded, "codeLabel"),
        footer: t("footer", &[name]),
        link,
        address_note,
    }
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn highlighted(color: &str, words: &str) -> String {
    let words = escape_html(words);
    format!("<span style=\"color:{color};font-weight:600;\">{words}</span>")
}

fn skeleton(strings: &ResetStrings) -> String {
    let code_note = if strings.code_note.is_empty() {
        ""
    } else {
        FRAGMENT_CODE_NOTE.trim_end()
    };
    let address_note = if strings.address_note.is_empty() {
        ""
    } else {
        FRAGMENT_ADDRESS_NOTE.trim_end()
    };
    SKELETON
        .replace("{{> logo}}", FRAGMENT_LOGO.trim_end())
        .replace("{{> code-note}}", code_note)
        .replace("{{> address-note}}", address_note)
}

/// `{{> name}}` partials inline a trusted fragment verbatim; `{{token}}` values
/// are escaped. Partials first, so a fragment may itself carry value tokens. The
/// `code-note` and `address-note` partials are conditional: an empty note drops
/// the block.
pub fn render_html(locale: &str, strings: &ResetStrings, server_name: &str, url: &str) -> String {
    let name = highlighted(HIGHLIGHT, server_name);
    let code = highlighted(ACCENT, &strings.code_label);
    let intro = escape_html(&strings.intro).replace("{name}", &name);
    let code_note = escape_html(&strings.code_note).replace("{code}", &code);
    skeleton(strings)
        .replace("{{lang}}", &escape_html(locale))
        .replace("{{subject}}", &escape_html(&strings.subject))
        .replace("{{preheader}}", &escape_html(&strings.preheader))
        .replace("{{heading}}", &escape_html(&strings.heading))
        .replace("{{intro}}", &intro)
        .replace("{{link}}", &escape_html(&strings.link))
        .replace("{{url}}", &escape_html(url))
        .replace("{{buttonLabel}}", &escape_html(&strings.button_label))
        .replace("{{codeNote}}", &code_note)
        .replace("{{addressNote}}", &escape_html(&strings.address_note))
        .replace("{{footer}}", &escape_html(&strings.footer))
        .replace("{{serverName}}", &escape_html(server_name))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn strings() -> ResetStrings {
        render_strings(EmailKind::Reset, "fr", "Home", "https://x/reset?token=abc")
    }

    #[test]
    fn html_escapes_values_and_keeps_only_the_styled_tokens() {
        let mut s = strings();
        s.intro = "Sur {name} <script>alert(1)</script>.".to_string();
        let html = render_html("fr", &s, "Home <b>x</b>", "https://x/reset?token=a\"b");
        assert!(!html.contains("<script>"));
        assert!(html.contains("&lt;script&gt;"));
        assert!(html.contains("token=a&quot;b"));
        assert!(html.contains("<span style=\"color:#F4F3F0;font-weight:600;\">Home &lt;b&gt;x&lt;/b&gt;</span>"));
        assert!(html.contains("<span style=\"color:#F4B642;font-weight:600;\">code à 8 caractères</span>"));
    }

    #[test]
    fn html_expands_fragments_and_leaves_no_token_behind() {
        let html = render_html("fr", &strings(), "Home", "https://x/reset?token=abc");
        assert!(html.contains("cid:logo"));
        assert!(!html.contains("{{"));
        assert!(html.contains("#0A0A0C"));
        assert!(html.contains("#F4B642"));
        assert!(html.contains("https://x/reset?token=abc"));
    }

    #[test]
    fn a_verification_email_drops_the_code_note_block() {
        let s = render_strings(EmailKind::Verify, "fr", "Home", "https://x/verify-email?token=abc");
        assert!(s.code_note.is_empty());
        let html = render_html("fr", &s, "Home", "https://x/verify-email?token=abc");
        assert!(!html.contains("{{"));
        assert!(!html.contains("#1C1C22"));
        assert!(html.contains("cid:logo"));
    }

    #[test]
    fn the_activation_email_links_only_to_the_relay_and_names_the_server() {
        let url = "https://mail.kroma.tv/confirm/v1.abc";
        let s = render_strings(EmailKind::Activate, "fr", "Home", url);
        let html = render_html("fr", &s, "Home", url);

        assert!(s.code_note.is_empty());
        assert!(s.text.contains(url));
        assert!(s.text.contains("Home"));
        assert!(s.preheader.contains("Home") && !s.preheader.contains("{name}"));
        assert!(!s.footer.contains("{name}"));
        assert!(html.contains(url));
        assert!(!html.contains("{{"));
        assert_eq!(html.matches("https://").count(), 2);
    }

    #[test]
    fn an_invitation_opens_the_app_and_names_the_page_on_the_server() {
        let page = "https://kroma.example/join?invite=abc";
        let in_the_app = "https://open.kroma.tv/#kroma.example/join?invite=abc";
        let s = render_strings(EmailKind::Invite, "en", "Home", page);
        let html = render_html("en", &s, "Home", page);

        assert!(s.text.contains(&format!("{in_the_app}\n\n{}\n{page}\n", s.address_note)));
        assert_eq!(s.text.matches("https://").count(), 2);
        assert_eq!(html.matches("https://").count(), 2);
        assert!(html.contains(&format!("href=\"{in_the_app}\"")));
        assert!(html.contains(&s.address_note) && html.contains(page));
        assert!(!s.text.contains("www.") && !html.contains("www."));
    }

    #[test]
    fn an_invitation_names_the_server_and_carries_no_code() {
        let page = "https://kroma.example/join?invite=abc";
        let s = render_strings(EmailKind::Invite, "en", "Home", page);
        let html = render_html("en", &s, "Home", page);

        assert!(s.code_note.is_empty());
        assert!(s.subject.contains("Home"));
        assert!(!s.preheader.contains("{name}") && !s.footer.contains("{name}"));
        assert!(!html.contains("{{") && !html.contains("#1C1C22"));
    }

    #[test]
    fn an_invitation_of_a_home_network_leads_straight_to_the_server() {
        let page = "http://192.168.1.5:4040/join?invite=abc";
        let s = render_strings(EmailKind::Invite, "en", "Home", page);
        let html = render_html("en", &s, "Home", page);

        assert_eq!(s.link, page);
        assert!(s.address_note.is_empty());
        assert_eq!(html.matches(page).count(), 2);
        assert!(!s.text.contains("open.kroma.tv") && !html.contains("open.kroma.tv"));
    }

    #[test]
    fn every_other_email_links_straight_to_its_page() {
        for kind in [EmailKind::Reset, EmailKind::Verify, EmailKind::Activate] {
            let s = render_strings(kind, "en", "Home", "https://x/page");

            assert_eq!(s.link, "https://x/page");
            assert!(s.address_note.is_empty());
            assert!(!s.text.contains("open.kroma.tv"));
        }
    }

    #[test]
    fn an_invitation_is_written_in_the_language_it_was_sent_in() {
        let fr = render_strings(EmailKind::Invite, "fr", "Home", "https://x");
        let en = render_strings(EmailKind::Invite, "en", "Home", "https://x");

        assert_ne!(fr.subject, en.subject);
        assert_ne!(fr.button_label, en.button_label);
        assert!(fr.text.contains("https://x") && en.text.contains("https://x"));
        assert!(!fr.heading.starts_with("email.") && !en.heading.starts_with("email."));
    }

    #[test]
    fn strings_follow_the_recipient_locale() {
        let fr = render_strings(EmailKind::Reset, "fr", "Home", "https://x");
        let en = render_strings(EmailKind::Reset, "en", "Home", "https://x");
        assert!(fr.subject.starts_with("Réinitialisez"));
        assert!(en.subject.starts_with("Reset your password"));
        assert!(en.text.contains("https://x"));

        let fr = render_strings(EmailKind::Verify, "fr", "Home", "https://x");
        let en = render_strings(EmailKind::Verify, "en", "Home", "https://x");
        assert!(fr.subject.contains('·'));
        assert!(en.subject.contains("Home"));
        assert_ne!(fr.heading, en.heading);
    }
}
