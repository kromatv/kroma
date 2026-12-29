//! `sections.personalize` the LLM-powered personalization pass: for every user
//! with enough watch history, cluster their taste, ask the configured LLM to name
//! a few sections + refine their taste profile, and cache the result. Served on
//! the home screen by [`crate::services::sections::build_home`]. Heavy + nightly.

use super::prelude::*;
use crate::infra::llm::LlmClient;
use crate::services::llm::Question;
use crate::services::sections::{generate, taste};

// Nightly: name per-account taste clusters into personalized rows.
pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("sections.personalize"),
    category: Category::Recommendations,
    schedule: Some("30 5 * * *"),
    triggers: &[],
    run,
};

// How many taste clusters (→ ~that many named sections) per user.
const PERSONALIZE_CLUSTERS: usize = 4;

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    let state = &ctx.state;
    let llm = crate::infra::llm::from_settings(&state.settings);
    if !llm.available() {
        ctx.warn("no LLM configured enable one under Admin → Général → IA; skipping");
        return Ok(());
    }
    ctx.info(format!("personalizing with {}", llm.describe()));
    state.vectors.refresh_if_stale(&state.db)?;
    let pass = Pass {
        ctx,
        llm: llm.as_ref(),
        max_tokens: crate::services::llm::localized_reply_budget(&state.settings, 64),
        vocabulary: crate::db::catalogue_genres(&state.db).unwrap_or_default(),
    };
    let users = crate::db::all_users_with_lang(&state.db)?;
    let tally = pass.every(&users)?;
    finish(ctx, &tally, users.len())
}

type Taste = (String, Vec<generate::GenSection>);

struct Pass<'a> {
    ctx: &'a JobContext,
    llm: &'a dyn LlmClient,
    max_tokens: u32,
    vocabulary: Vec<String>,
}

#[derive(Default)]
struct Tally {
    named: usize,
    unanswered: usize,
}

enum Outcome {
    Skipped,
    Named,
    Unanswered,
}

impl Pass<'_> {
    fn every(&self, users: &[(String, Option<String>)]) -> Result<Tally> {
        let mut tally = Tally::default();
        for (i, (uid, lang)) in users.iter().enumerate() {
            if self.ctx.cancelled() {
                self.ctx.warn("cancellation requested stopping");
                break;
            }
            self.ctx.progress(i + 1, users.len());
            match self.user(uid, lang.as_deref())? {
                Outcome::Skipped => {}
                Outcome::Named => tally.named += 1,
                Outcome::Unanswered => tally.unanswered += 1,
            }
        }
        Ok(tally)
    }

    fn user(&self, uid: &str, lang: Option<&str>) -> Result<Outcome> {
        let state = &self.ctx.state;
        let watched = crate::db::recent_watched_ids(&state.db, uid).unwrap_or_default();
        let clusters = taste::cluster(&state.db, &state.vectors, &watched, PERSONALIZE_CLUSTERS);
        if clusters.is_empty() {
            self.skip(uid, &watched);
            return Ok(Outcome::Skipped);
        }
        let (system, user) = self.prompt(uid, lang, &clusters);
        self.ctx.debug(format!(
            "{}: {} taste clusters → {} ({} prompt chars)",
            short_id(uid),
            clusters.len(),
            self.llm.describe(),
            system.len() + user.len()
        ));
        let question = Question {
            llm: self.llm,
            system: &system,
            user: &user,
            max_tokens: self.max_tokens,
        };
        let problem = match question.read_with(|reply| self.usable(reply)) {
            Ok(Ok(taste)) => return self.keep(uid, &taste),
            Ok(Err(problem)) => problem,
            Err(e) => format!("LLM request failed: {e:#}"),
        };
        self.ctx.error(format!("{}: {problem}", short_id(uid)));
        Ok(Outcome::Unanswered)
    }

    fn prompt(
        &self,
        uid: &str,
        lang: Option<&str>,
        clusters: &[taste::Cluster],
    ) -> (String, String) {
        let locale = lang
            .and_then(crate::i18n::normalize)
            .unwrap_or(crate::i18n::DEFAULT_LOCALE);
        let prev = crate::db::get_user_taste(&self.ctx.state.db, uid)
            .ok()
            .flatten()
            .and_then(|(p, _)| p);
        generate::build_prompt(locale, prev.as_deref(), clusters, &self.vocabulary)
    }

    fn skip(&self, uid: &str, watched: &[String]) {
        let embedded = self.ctx.state.vectors.vectors_for(watched).len();
        self.ctx.debug(format!(
            "{}: {} watched / {} with embeddings (< {} required) skipping",
            short_id(uid),
            watched.len(),
            embedded,
            taste::MIN_WATCHED
        ));
    }

    fn usable(&self, reply: &str) -> std::result::Result<Taste, String> {
        let problem = match generate::parse_response(reply, &self.vocabulary) {
            Ok((_, sections)) if sections.is_empty() => {
                "model returned no usable sections".to_owned()
            }
            Ok(taste) => return Ok(taste),
            Err(e) => format!("could not parse model reply: {e}"),
        };
        Err(format!("{problem} reply: {}", snippet(reply)))
    }

    fn keep(&self, uid: &str, (profile, sections): &Taste) -> Result<Outcome> {
        let json = serde_json::to_string(sections).unwrap_or_else(|_| "[]".into());
        crate::db::set_user_taste(&self.ctx.state.db, uid, Some(profile), &json)?;
        self.ctx
            .info(format!("{}: {} sections", short_id(uid), sections.len()));
        Ok(Outcome::Named)
    }
}

fn finish(ctx: &JobContext, tally: &Tally, total: usize) -> Result<()> {
    ctx.info(format!("personalized {}/{total} users", tally.named));
    crate::services::sections::embed_phrases(&ctx.state);
    ctx.state
        .events
        .publish(crate::infra::events::ServerEvent::LibraryUpdated);
    if tally.unanswered > 0 && tally.named == 0 {
        anyhow::bail!(
            "the model gave no usable answer for any account ({} asked)",
            tally.unanswered
        );
    }
    Ok(())
}

fn short_id(id: &str) -> &str {
    &id[..id.len().min(8)]
}

#[cfg(test)]
mod tests {
    use super::{run, short_id};
    use crate::services::jobs::JobContext;
    use crate::state::SharedState;
    use crate::test_support::{
        seed_movie, seed_play, test_state, test_state_with_embedder, FakeLlm,
    };

    fn seed_history(state: &SharedState, user: &str) {
        for n in 0..8 {
            let id = format!("itm-{n}");
            seed_movie(state, &id);
            let v = if n < 4 { [1.0f32, 0.0] } else { [0.0f32, 1.0] };
            crate::db::set_item_vector(&state.db, &id, &v).unwrap();
            seed_play(state, user, &id, kroma_primitives::now_secs() - n);
        }
    }

    fn user_of(state: &SharedState) -> String {
        kroma_db::create_user(&state.db, "ana@t.dev", "Ana", "h", &[])
            .unwrap()
            .id
    }

    const GOOD_REPLY: &str = r#"{
        "profile": "Likes slow thrillers and 90s comedies.",
        "sections": [
            {"title": "Slow Burn Thrillers", "query": "tense patient thriller"},
            {"title": "90s Comfort Comedies", "query": "warm nineties comedy"}
        ]
    }"#;

    #[test]
    fn without_an_llm_the_pass_is_skipped_rather_than_failed() {
        let state = test_state();
        let user = user_of(&state);
        seed_history(&state, &user);
        run(&JobContext::for_test(state.clone())).unwrap();
        assert!(crate::db::get_user_taste(&state.db, &user)
            .unwrap()
            .is_none());
    }

    #[test]
    fn a_named_taste_profile_is_cached_for_the_home_screen() {
        let state = test_state();
        let user = user_of(&state);
        seed_history(&state, &user);
        let llm = FakeLlm::always(GOOD_REPLY);
        llm.configure(&state);

        run(&JobContext::for_test(state.clone())).unwrap();

        let (profile, sections) = crate::db::get_user_taste(&state.db, &user)
            .unwrap()
            .unwrap();
        assert_eq!(
            profile.as_deref(),
            Some("Likes slow thrillers and 90s comedies.")
        );
        assert!(sections.contains("Slow Burn Thrillers"), "{sections}");
        assert!(sections.contains("90s Comfort Comedies"), "{sections}");
        assert_eq!(llm.requests().len(), 1);
    }

    #[test]
    fn the_rows_a_model_named_are_embedded_before_a_home_asks_for_them() {
        let asked = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
        let heard = std::sync::Arc::clone(&asked);
        let state = test_state_with_embedder(crate::point::Point::stub(
            "embedder",
            move |method, body| {
                heard
                    .lock()
                    .unwrap()
                    .push(body["text"].as_str().unwrap_or(method).to_string());
                match method {
                    "meta" => Some(serde_json::json!({ "dim": 2, "relevance_floor": 0.1 })),
                    _ => Some(serde_json::json!([0.6, 0.8])),
                }
            },
        ));
        let user = user_of(&state);
        seed_history(&state, &user);
        state
            .db
            .execute(
                "INSERT INTO translations (subject_kind,subject_id,lang,source,data,updated_at) \
             VALUES ('item','itm-0','en','tmdb','{\"genres\":[\"Thriller\"]}',0)",
                [],
            )
            .unwrap();
        let llm = FakeLlm::always(
            r#"{"profile": "p", "sections": [{"title": "Slow Burn", "query": "tense patient thriller", "genres": ["Thriller"]}]}"#,
        );
        llm.configure(&state);

        run(&JobContext::for_test(state.clone())).unwrap();

        assert!(asked
            .lock()
            .unwrap()
            .contains(&"tense patient thriller".to_string()));
    }

    #[test]
    fn a_user_with_no_history_is_skipped_without_asking_the_model() {
        let state = test_state();
        let user = user_of(&state);
        let llm = FakeLlm::always(GOOD_REPLY);
        llm.configure(&state);

        run(&JobContext::for_test(state.clone())).unwrap();
        assert!(crate::db::get_user_taste(&state.db, &user)
            .unwrap()
            .is_none());
        assert!(
            llm.requests().is_empty(),
            "the model was asked about an empty history"
        );
    }

    #[test]
    fn a_reply_the_model_mangled_leaves_the_previous_profile_alone() {
        let state = test_state();
        let user = user_of(&state);
        seed_history(&state, &user);
        crate::db::set_user_taste(&state.db, &user, Some("Previously known"), "[]").unwrap();

        for bad in [
            FakeLlm::always("I'd rather not."),                  // not JSON
            FakeLlm::always(r#"{"profile":"x","sections":[]}"#), // no usable sections
            FakeLlm::failing(500),                               // provider down
        ] {
            bad.configure(&state);
            let failed = run(&JobContext::for_test(state.clone()));
            assert!(failed.is_err());
            let (profile, _) = crate::db::get_user_taste(&state.db, &user)
                .unwrap()
                .unwrap();
            assert_eq!(profile.as_deref(), Some("Previously known"));
        }
    }

    #[test]
    fn a_reply_that_cannot_be_read_is_asked_for_once_more() {
        for mangled in [
            r#"{"profile":"x","sections":[{"title":"Slow Burn"},{oops}]}"#,
            r#"{"profile":"x","sections":[]}"#,
        ] {
            let state = test_state();
            let user = user_of(&state);
            seed_history(&state, &user);
            let llm = FakeLlm::in_turn(&[mangled, GOOD_REPLY]);
            llm.configure(&state);

            run(&JobContext::for_test(state.clone())).unwrap();

            let (_, sections) = crate::db::get_user_taste(&state.db, &user)
                .unwrap()
                .unwrap();
            let asked = llm.requests();
            assert!(sections.contains("Slow Burn Thrillers"), "{sections}");
            assert_eq!(asked.len(), 2);
            assert_eq!(asked[0], asked[1]);
        }
    }

    #[test]
    fn a_model_that_mangles_both_replies_is_left_alone() {
        let state = test_state();
        let user = user_of(&state);
        seed_history(&state, &user);
        let llm = FakeLlm::in_turn(&["I'd rather not.", "Still no.", GOOD_REPLY]);
        llm.configure(&state);

        let failed = run(&JobContext::for_test(state.clone()));

        assert!(failed.is_err());
        assert_eq!(llm.requests().len(), 2);
    }

    #[test]
    fn a_pass_no_account_got_an_answer_for_fails_and_says_how_many_were_asked() {
        let state = test_state();
        let user = user_of(&state);
        seed_history(&state, &user);
        let llm = FakeLlm::failing(503);
        llm.configure(&state);

        let error = run(&JobContext::for_test(state.clone())).unwrap_err();

        assert_eq!(
            error.to_string(),
            "the model gave no usable answer for any account (1 asked)"
        );
        assert_eq!(llm.requests().len(), 1);
    }

    #[test]
    fn one_answered_account_is_enough_for_the_pass_to_succeed() {
        let state = test_state();
        let ana = user_of(&state);
        let bo = kroma_db::create_user(&state.db, "bo@t.dev", "Bo", "h", &[])
            .unwrap()
            .id;
        seed_history(&state, &ana);
        for n in 0..8 {
            seed_play(
                &state,
                &bo,
                &format!("itm-{n}"),
                kroma_primitives::now_secs() - n,
            );
        }
        let calls = std::sync::atomic::AtomicUsize::new(0);
        let llm = FakeLlm::routed(move |_| {
            match calls.fetch_add(1, std::sync::atomic::Ordering::SeqCst) {
                0 => (503, serde_json::json!({ "error": "busy" })),
                _ => (
                    200,
                    serde_json::json!({ "choices": [{ "message": { "content": GOOD_REPLY } }] }),
                ),
            }
        });
        llm.configure(&state);

        run(&JobContext::for_test(state.clone())).unwrap();

        let named = [&ana, &bo]
            .into_iter()
            .filter(|user| {
                crate::db::get_user_taste(&state.db, user)
                    .unwrap()
                    .is_some()
            })
            .count();
        assert_eq!(named, 1);
        assert_eq!(llm.requests().len(), 2);
    }

    #[test]
    fn the_previous_profile_is_offered_back_to_the_model() {
        let state = test_state();
        let user = user_of(&state);
        seed_history(&state, &user);
        crate::db::set_user_taste(&state.db, &user, Some("Fond of heist films"), "[]").unwrap();
        let llm = FakeLlm::always(GOOD_REPLY);
        llm.configure(&state);

        run(&JobContext::for_test(state.clone())).unwrap();
        let prompt = llm.requests()[0].to_string();
        assert!(
            prompt.contains("Fond of heist films"),
            "the prior profile was not sent"
        );
    }

    #[test]
    fn a_cancelled_pass_stops_without_touching_the_rest() {
        let state = test_state();
        let user = user_of(&state);
        seed_history(&state, &user);
        let llm = FakeLlm::always(GOOD_REPLY);
        llm.configure(&state);

        run(&JobContext::cancelled_for_test(state.clone())).unwrap();
        assert!(crate::db::get_user_taste(&state.db, &user)
            .unwrap()
            .is_none());
        assert!(llm.requests().is_empty());
    }

    #[test]
    fn short_id_truncates_to_eight_bytes() {
        assert_eq!(short_id("0123456789abcdef"), "01234567");
        assert_eq!(short_id("abc"), "abc");
        assert_eq!(short_id("01234567"), "01234567");
        assert_eq!(short_id(""), "");
    }
}
