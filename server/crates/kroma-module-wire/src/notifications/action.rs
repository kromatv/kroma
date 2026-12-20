//! A notification's action buttons, in both their unrendered and rendered form.

use serde::{Deserialize, Serialize};

/// What an action button does when tapped.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ActionKind {
    Link,
    Api,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ActionStyle {
    #[default]
    Default,
    Primary,
    Danger,
}

/// What a button says it does, from a vocabulary every client knows. The verb
/// names the button's words in every language, and the buttons a phone can show
/// on a banner: a phone only shows buttons from sets it registered at launch,
/// and it registers one per run of one or two verbs.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ActionVerb {
    Open,
    Watch,
    Join,
    Accept,
    Approve,
    Retry,
    Decline,
    Deny,
    Later,
    Dismiss,
}

crate::spellings! {
    ActionVerb {
        Open => "open",
        Watch => "watch",
        Join => "join",
        Accept => "accept",
        Approve => "approve",
        Retry => "retry",
        Decline => "decline",
        Deny => "deny",
        Later => "later",
        Dismiss => "dismiss",
    }
}

impl ActionVerb {
    pub const ALL: [ActionVerb; 10] = [
        ActionVerb::Open,
        ActionVerb::Watch,
        ActionVerb::Join,
        ActionVerb::Accept,
        ActionVerb::Approve,
        ActionVerb::Retry,
        ActionVerb::Decline,
        ActionVerb::Deny,
        ActionVerb::Later,
        ActionVerb::Dismiss,
    ];

    /// The words the button carries when its producer names none.
    pub fn label_key(self) -> String {
        format!("notifications.action.{}", self.as_str())
    }

    /// Whether a press brings the app forward: a verb that goes somewhere is a
    /// `link`, one that answers from the banner is an `api` call.
    pub fn opens_app(self) -> bool {
        matches!(
            self,
            ActionVerb::Open | ActionVerb::Watch | ActionVerb::Join
        )
    }

    /// The kind of action this verb is said on.
    pub fn kind(self) -> ActionKind {
        if self.opens_app() {
            ActionKind::Link
        } else {
            ActionKind::Api
        }
    }

    /// How the button looks: a refusal is a danger, putting it off is quiet, and
    /// anything else is the answer the notification hopes for.
    pub fn style(self) -> ActionStyle {
        match self {
            ActionVerb::Decline | ActionVerb::Deny => ActionStyle::Danger,
            ActionVerb::Later | ActionVerb::Dismiss => ActionStyle::Default,
            _ => ActionStyle::Primary,
        }
    }
}

/// The set of banner buttons a phone shows for a notification whose first two
/// buttons say `verbs`: `kroma.<verb>` or `kroma.<verb>.<verb>`, each button of
/// the set named by its verb. `None` when there is no button, or one has no verb.
pub fn banner_set(verbs: impl IntoIterator<Item = Option<ActionVerb>>) -> Option<String> {
    let said: Option<Vec<&str>> = verbs
        .into_iter()
        .take(2)
        .map(|verb| verb.map(ActionVerb::as_str))
        .collect();
    said.filter(|said| !said.is_empty())
        .map(|said| format!("kroma.{}", said.join(".")))
}

/// One button on a notification. `label` is rendered from an i18n key before it
/// goes out (see [`NotificationSpec`], which carries `label_key` instead).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationAction {
    pub id: String,
    pub label: String,
    pub kind: ActionKind,
    // Client route for `ActionKind::Link`, API path for `ActionKind::Api`.
    pub href: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub method: Option<String>,
    #[serde(default)]
    pub style: ActionStyle,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub verb: Option<ActionVerb>,
}

/// The unrendered half of an action, as producers declare it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionSpec {
    pub id: String,
    /// Empty when a verb names the words.
    #[serde(default)]
    pub label_key: String,
    pub kind: ActionKind,
    pub href: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub method: Option<String>,
    #[serde(default)]
    pub style: ActionStyle,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub verb: Option<ActionVerb>,
}

impl ActionSpec {
    /// A button that opens `href`, a path in the app.
    pub fn link(id: impl Into<String>, href: impl Into<String>) -> Self {
        Self::of(id, ActionKind::Link, href)
    }

    /// A button that `POST`s to `href` with the reader's own session and settles
    /// the notification for them once it answers 2xx.
    pub fn api(id: impl Into<String>, href: impl Into<String>) -> Self {
        Self {
            method: Some("POST".into()),
            ..Self::of(id, ActionKind::Api, href)
        }
    }

    fn of(id: impl Into<String>, kind: ActionKind, href: impl Into<String>) -> Self {
        Self {
            id: id.into(),
            label_key: String::new(),
            kind,
            href: href.into(),
            method: None,
            style: ActionStyle::Default,
            verb: None,
        }
    }

    /// A button that says `verb`, named by it, with its words, its kind and its
    /// look: `href` is a path in the app for a verb that goes somewhere, and
    /// the route it `POST`s to for one that answers.
    pub fn says(verb: ActionVerb, href: impl Into<String>) -> Self {
        let button = match verb.kind() {
            ActionKind::Link => Self::link(verb.as_str(), href),
            ActionKind::Api => Self::api(verb.as_str(), href),
        };
        Self {
            verb: Some(verb),
            style: verb.style(),
            ..button
        }
    }

    /// The key the button's words are read from: the producer's, else the verb's.
    pub fn words(&self) -> String {
        match (self.label_key.is_empty(), self.verb) {
            (true, Some(verb)) => verb.label_key(),
            _ => self.label_key.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_verb_round_trips_through_its_wire_string() {
        for verb in ActionVerb::ALL {
            let json = serde_json::to_string(&verb).unwrap();

            assert_eq!(json, format!("\"{}\"", verb.as_str()));
            assert_eq!(ActionVerb::parse(verb.as_str()), Some(verb));
        }
        assert_eq!(ActionVerb::parse("snooze"), None);
    }

    #[test]
    fn the_banner_set_is_named_by_the_first_two_verbs_and_only_when_each_has_one() {
        let join = Some(ActionVerb::Join);
        let later = Some(ActionVerb::Later);

        assert_eq!(banner_set([join, later]).as_deref(), Some("kroma.join.later"));
        assert_eq!(banner_set([join]).as_deref(), Some("kroma.join"));
        assert_eq!(banner_set([join, later, join]).as_deref(), Some("kroma.join.later"));
        assert_eq!(banner_set([join, None]), None);
        assert_eq!(banner_set([]), None);
    }

    #[test]
    fn a_verb_that_goes_somewhere_is_a_link_and_one_that_answers_is_a_call() {
        let links: Vec<ActionVerb> = ActionVerb::ALL
            .into_iter()
            .filter(|verb| verb.kind() == ActionKind::Link)
            .collect();

        assert_eq!(
            links,
            [ActionVerb::Open, ActionVerb::Watch, ActionVerb::Join]
        );
    }

    #[test]
    fn an_action_with_a_verb_and_no_words_of_its_own_reads_the_verbs() {
        let join = ActionSpec::says(ActionVerb::Join, "/together/r1");
        let own = ActionSpec {
            label_key: "notifications.invite.join".into(),
            ..ActionSpec::says(ActionVerb::Join, "/together/r1")
        };

        assert_eq!(join.words(), "notifications.action.join");
        assert_eq!(own.words(), "notifications.invite.join");
    }

    #[test]
    fn a_verb_names_the_button_and_decides_how_it_is_sent_and_looks() {
        let later = ActionSpec::says(ActionVerb::Later, "/api/module/tv.acme.rooms/r1/decline");
        let join = ActionSpec::says(ActionVerb::Join, "/rooms/r1");
        let deny = ActionSpec::says(ActionVerb::Deny, "/api/requests/r1/deny");

        assert_eq!((later.id.as_str(), later.kind), ("later", ActionKind::Api));
        assert_eq!(later.method.as_deref(), Some("POST"));
        assert_eq!(later.style, ActionStyle::Default);
        assert_eq!((join.id.as_str(), join.kind), ("join", ActionKind::Link));
        assert_eq!(join.method, None);
        assert_eq!(join.style, ActionStyle::Primary);
        assert_eq!(deny.style, ActionStyle::Danger);
    }

    #[test]
    fn a_button_from_a_module_built_before_verbs_still_parses() {
        let raw = r#"{"id":"approve","labelKey":"notifications.action.approve","kind":"api","href":"/api/requests/r1/approve"}"#;

        let action: ActionSpec = serde_json::from_str(raw).unwrap();

        assert_eq!(action.verb, None);
        assert_eq!(action.words(), "notifications.action.approve");
    }

    #[test]
    fn a_button_named_only_by_its_verb_parses_without_words() {
        let raw = r#"{"id":"join","kind":"link","href":"/rooms/r1","verb":"join"}"#;

        let action: ActionSpec = serde_json::from_str(raw).unwrap();

        assert_eq!(action.label_key, "");
        assert_eq!(action.verb, Some(ActionVerb::Join));
    }
}
