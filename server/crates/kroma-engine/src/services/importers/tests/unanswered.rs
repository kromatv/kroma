use super::*;

#[test]
fn an_importer_s_own_failure_comes_back_in_its_words_and_bounded() {
    let (importers, _) = answering(json!({ "Err": "the other server did not answer" }));
    let (wordy, _) = answering(json!({ "Err": "e".repeat(MAX_REASON_CHARS * 4) }));

    let said = importers.survey(IMPORTER, &server());
    let clipped = wordy.survey(IMPORTER, &server());

    assert_eq!(
        said,
        Err(Unanswered::Failed("the other server did not answer".into()))
    );
    assert_eq!(
        clipped,
        Err(Unanswered::Failed("e".repeat(MAX_REASON_CHARS)))
    );
}

#[test]
fn an_answer_that_is_not_the_contract_s_is_unreadable() {
    let (bare, _) = answering(json!({ "libraries": [] }));
    let (wrong, _) = answering(json!({ "Ok": { "libraries": "none" } }));
    let silent: StubFn = Arc::new(|_, _| None);
    let silent = Importers::new(Point::stubs(POINT, vec![(IMPORTER, silent)]));

    for importers in [bare, wrong, silent] {
        let survey = importers.survey(IMPORTER, &server());

        assert!(
            matches!(survey, Err(Unanswered::Unreadable(_))),
            "{survey:?}"
        );
    }
}

#[test]
fn an_importer_that_is_not_running_is_absent() {
    let (importers, sent) = answering(json!({ "Ok": {} }));
    let nobody = Importers::new(Point::absent(POINT));
    let pin = serde_json::from_value(json!({
        "signIn": "s-1", "server": "srv", "user": "42", "pin": "1234",
    }));
    let pin: UnlockAsk = pin.unwrap();

    let other = importers.survey("tv.x.not-installed", &server());
    let none = nobody.survey(IMPORTER, &server());
    let locked = nobody.unlock(IMPORTER, &pin);

    assert_eq!(other, Err(Unanswered::Absent));
    assert_eq!(none, Err(Unanswered::Absent));
    assert_eq!(locked, Err(Unanswered::Absent));
    assert!(sent.lock().unwrap().is_empty());
    assert!(nobody.answering().is_empty());
    assert_eq!(importers.answering(), vec![IMPORTER]);
}
