use super::*;

fn declined(pool: &Pool) {
    admitted(pool, &provider(), lea(), &signing_in());
    let id = db::list_join_requests(pool, false).unwrap().remove(0).id;
    assert!(db::block_join_request(pool, &id).unwrap());
}

fn invited(pool: &Pool) -> Intent {
    Intent::SignIn {
        invite: Some(invite(pool, &[Permission::Playback])),
    }
}

fn invite_is_spent(pool: &Pool) -> bool {
    db::get_invite(pool, "invite-token").unwrap().unwrap().used
}

#[test]
fn a_declined_identity_is_refused_with_an_invitation_in_hand_and_leaves_it_unspent() {
    let p = pool();
    declined(&p);
    let intent = invited(&p);

    let outcome = admitted(&p, &provider(), lea(), &intent);

    assert_eq!(outcome, Outcome::Refused(Refusal::Blocked));
    assert!(!invite_is_spent(&p));
}

#[test]
fn an_identity_declined_while_it_was_signing_in_is_not_filed_again() {
    let p = pool();
    declined(&p);
    let provider = provider();
    let sign_in = SignIn {
        pool: &p,
        provider: &provider,
        now: NOW,
    };

    let outcome = sign_in.ask(lea(), "lea@id.test").unwrap();

    assert_eq!(outcome, Outcome::Refused(Refusal::Blocked));
}

#[test]
fn a_declined_identity_is_refused_by_a_provider_that_creates_accounts() {
    let p = pool();
    declined(&p);
    let mut open = provider();
    open.new_people = NewPeople::Create;

    let outcome = admitted(&p, &open, lea(), &signing_in());

    assert_eq!(outcome, Outcome::Refused(Refusal::Blocked));
    assert_eq!(db::user_count(&p).unwrap(), 0);
}

#[test]
fn a_declined_identity_with_no_email_is_refused_as_declined() {
    let p = pool();
    declined(&p);
    let mut anonymous = lea();
    anonymous.person.email = None;

    let outcome = admitted(&p, &provider(), anonymous, &signing_in());

    assert_eq!(outcome, Outcome::Refused(Refusal::Blocked));
}

#[test]
fn an_identity_with_an_account_signs_in_even_when_it_was_declined_before() {
    let p = pool();
    declined(&p);
    let user = member(&p, "lea@test.dev", "lea");
    link(&p, &user, &lea()).unwrap();

    let outcome = admitted(&p, &provider(), lea(), &signing_in());

    assert!(matches!(outcome, Outcome::SignedIn { user_id, created: false } if user_id == user));
}

#[test]
fn an_invitation_is_not_spent_on_a_person_with_no_email() {
    let p = pool();
    let intent = invited(&p);
    let mut anonymous = lea();
    anonymous.person.email = None;

    let outcome = admitted(&p, &provider(), anonymous, &intent);

    assert_eq!(outcome, Outcome::Refused(Refusal::NoEmail));
    assert!(!invite_is_spent(&p));
}

#[test]
fn an_invitation_is_not_spent_on_an_email_another_account_holds() {
    let p = pool();
    let intent = invited(&p);
    member(&p, "lea@id.test", "someone");

    let outcome = admitted(&p, &provider(), lea(), &intent);

    assert_eq!(outcome, Outcome::Waiting(Waiting::EmailTaken, lea()));
    assert!(!invite_is_spent(&p));
}

#[test]
fn an_email_another_account_holds_files_no_join_request() {
    let p = pool();
    member(&p, "lea@id.test", "someone");

    let outcome = admitted(&p, &provider(), lea(), &signing_in());

    assert_eq!(outcome, Outcome::Waiting(Waiting::EmailTaken, lea()));
    assert!(db::list_join_requests(&p, false).unwrap().is_empty());
}

#[test]
fn an_invitation_decides_the_permissions_even_where_the_provider_creates_accounts() {
    let p = pool();
    let intent = invited(&p);
    let mut open = provider();
    open.new_people = NewPeople::Create;
    open.permissions = vec![Permission::Playback, Permission::RequestsCreate];
    open.libraries = LibraryScope::Only(vec!["films".into()]);

    let outcome = admitted(&p, &open, lea(), &intent);

    let Outcome::SignedIn { user_id, .. } = outcome else {
        panic!("expected an account, got {outcome:?}");
    };
    let user = db::user_by_id(&p, &user_id).unwrap().unwrap();
    assert_eq!(user.permissions, [Permission::Playback]);
    assert_eq!(user.libraries, LibraryScope::All);
}

#[test]
fn an_unknown_invitation_is_refused_by_a_provider_that_creates_accounts() {
    let p = pool();
    let mut open = provider();
    open.new_people = NewPeople::Create;
    let intent = Intent::SignIn {
        invite: Some("made-up".into()),
    };

    let outcome = admitted(&p, &open, lea(), &intent);

    assert_eq!(outcome, Outcome::Refused(Refusal::InviteInvalid));
    assert_eq!(db::user_count(&p).unwrap(), 0);
}

#[test]
fn an_identity_an_account_that_waits_holds_makes_no_second_account() {
    let p = pool();
    let user = member(&p, "lea@test.dev", "lea");
    link(&p, &user, &lea()).unwrap();
    p.execute("UPDATE users SET waiting = 1 WHERE id = ?1", [&user])
        .unwrap();
    let mut open = provider();
    open.new_people = NewPeople::Create;

    let outcome = admitted(&p, &open, lea(), &signing_in());

    assert_eq!(outcome, Outcome::Refused(Refusal::LinkedElsewhere));
    assert_eq!(db::user_count(&p).unwrap(), 1);
}

#[test]
fn a_join_request_nobody_answered_for_a_month_makes_room_for_a_new_one() {
    let p = pool();
    admitted(&p, &provider(), lea(), &signing_in());

    let month_later = NOW + REQUEST_TTL_SECS;
    let at_the_limit = admit(&p, &provider(), lea(), &signing_in(), month_later).unwrap();
    let past_it = admit(&p, &provider(), lea(), &signing_in(), month_later + 1).unwrap();

    assert_eq!(
        [at_the_limit, past_it],
        [false, true].map(|filed| Outcome::Waiting(Waiting::Requested { filed }, lea()))
    );
}

#[test]
fn a_person_let_in_another_way_no_longer_waits() {
    let p = pool();
    admitted(&p, &provider(), lea(), &signing_in());
    let intent = invited(&p);

    admitted(&p, &provider(), lea(), &intent);

    assert!(db::list_join_requests(&p, false).unwrap().is_empty());
}

#[test]
fn only_a_person_left_waiting_can_be_claimed() {
    let waiting = Outcome::Waiting(Waiting::EmailTaken, lea());
    let refused = Outcome::Refused(Refusal::Blocked);

    assert!(waiting.can_be_claimed());
    assert!(!refused.can_be_claimed());
}
