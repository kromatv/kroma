mod declined_or_invited;
mod linking;

use kroma_domain::{LibraryScope, Permission};

use super::*;
use crate::db::testing::TempPool;
use crate::services::settings::NewPeople;

const ISSUER: &str = "https://id.test";
const NOW: i64 = 1_800_000_000;

pub(super) fn pool() -> TempPool {
    crate::db::testing::temp_pool("sso-admit")
}

pub(super) fn provider() -> Provider {
    Provider {
        id: "p0".into(),
        new_people: NewPeople::Ask,
        ..Provider::default()
    }
}

pub(super) fn lea() -> Identity {
    Identity {
        issuer: ISSUER.into(),
        person: Person {
            subject: "sub-lea".into(),
            username: Some("lea".into()),
            email: Some("lea@id.test".into()),
            name: Some("Léa".into()),
            groups: vec!["family".into()],
        },
    }
}

pub(super) fn signing_in() -> Intent {
    Intent::SignIn { invite: None }
}

pub(super) fn member(pool: &Pool, email: &str, username: &str) -> String {
    db::create_user(pool, email, username, "hash", &[Permission::Playback])
        .unwrap()
        .id
}

pub(super) fn admitted(
    pool: &Pool,
    provider: &Provider,
    identity: Identity,
    intent: &Intent,
) -> Outcome {
    admit(pool, provider, identity, intent, NOW).unwrap()
}

fn invite(pool: &Pool, permissions: &[Permission]) -> String {
    let owner = member(pool, "owner@test.dev", "owner");
    db::create_invite(pool, "invite-token", permissions, &owner, NOW + 3600).unwrap();
    "invite-token".to_string()
}

#[test]
fn a_linked_identity_signs_in_as_its_account() {
    let p = pool();
    let user = member(&p, "lea@test.dev", "lea");
    link(&p, &user, &lea()).unwrap();

    let outcome = admitted(&p, &provider(), lea(), &signing_in());

    assert_eq!(
        outcome,
        Outcome::SignedIn {
            user_id: user,
            created: false
        }
    );
}

#[test]
fn a_stranger_becomes_a_join_request_and_asking_again_files_no_second_one() {
    let p = pool();

    let first = admitted(&p, &provider(), lea(), &signing_in());
    let again = admitted(&p, &provider(), lea(), &signing_in());

    assert_eq!(
        first,
        Outcome::Waiting(Waiting::Requested { filed: true }, lea())
    );
    assert_eq!(
        again,
        Outcome::Waiting(Waiting::Requested { filed: false }, lea())
    );
    let waiting = db::list_join_requests(&p, false).unwrap();
    assert_eq!(waiting.len(), 1);
    assert_eq!(waiting[0].username, "lea");
    assert_eq!(db::user_count(&p).unwrap(), 0);
}

#[test]
fn a_declined_identity_is_refused() {
    let p = pool();
    admitted(&p, &provider(), lea(), &signing_in());
    let id = db::list_join_requests(&p, false).unwrap().remove(0).id;
    db::block_join_request(&p, &id).unwrap();

    let outcome = admitted(&p, &provider(), lea(), &signing_in());

    assert_eq!(outcome, Outcome::Refused(Refusal::Blocked));
}

#[test]
fn a_full_waiting_list_refuses_the_next_stranger() {
    let p = pool();
    for n in 0..MAX_WAITING_REQUESTS {
        let mut someone = lea();
        someone.person.subject = format!("sub-{n}");
        someone.person.email = Some(format!("{n}@id.test"));
        admitted(&p, &provider(), someone, &signing_in());
    }

    let outcome = admitted(&p, &provider(), lea(), &signing_in());

    assert_eq!(outcome, Outcome::Refused(Refusal::Full));
}

#[test]
fn a_provider_that_creates_accounts_gives_its_own_permissions_and_libraries() {
    let p = pool();
    let mut open = provider();
    open.new_people = NewPeople::Create;
    open.permissions = vec![Permission::Playback, Permission::RequestsCreate];
    open.libraries = LibraryScope::Only(vec!["films".into()]);

    let outcome = admitted(&p, &open, lea(), &signing_in());

    let Outcome::SignedIn { user_id, created } = outcome else {
        panic!("expected an account, got {outcome:?}");
    };
    assert!(created);
    let user = db::user_by_id(&p, &user_id).unwrap().unwrap();
    assert_eq!(user.username, "lea");
    assert_eq!(user.email, "lea@id.test");
    assert_eq!(user.permissions, open.permissions);
    assert_eq!(user.libraries, open.libraries);
}

#[test]
fn a_username_already_taken_gets_the_next_free_number() {
    let p = pool();
    member(&p, "a@test.dev", "lea");
    member(&p, "b@test.dev", "lea2");
    let mut open = provider();
    open.new_people = NewPeople::Create;

    let outcome = admitted(&p, &open, lea(), &signing_in());

    let Outcome::SignedIn { user_id, .. } = outcome else {
        panic!("expected an account, got {outcome:?}");
    };
    assert_eq!(
        db::user_by_id(&p, &user_id).unwrap().unwrap().username,
        "lea3"
    );
}

#[test]
fn an_email_another_account_holds_never_creates_or_links_anything() {
    let p = pool();
    let existing = member(&p, "lea@id.test", "someone");
    let mut open = provider();
    open.new_people = NewPeople::Create;

    let outcome = admitted(&p, &open, lea(), &signing_in());

    assert_eq!(outcome, Outcome::Waiting(Waiting::EmailTaken, lea()));
    assert_eq!(db::user_count(&p).unwrap(), 1);
    assert!(db::list_identities(&p, &existing).unwrap().is_empty());
}

#[test]
fn a_provider_nobody_changed_turns_a_stranger_away() {
    let p = pool();
    let untouched = Provider {
        id: "p0".into(),
        ..Provider::default()
    };

    let outcome = admitted(&p, &untouched, lea(), &signing_in());

    assert_eq!(outcome, Outcome::Waiting(Waiting::InvitationOnly, lea()));
}

#[test]
fn an_invitation_only_provider_turns_a_stranger_away_without_filing_anything() {
    let p = pool();
    let mut closed = provider();
    closed.new_people = NewPeople::Invite;

    let outcome = admitted(&p, &closed, lea(), &signing_in());

    assert_eq!(outcome, Outcome::Waiting(Waiting::InvitationOnly, lea()));
    assert!(db::list_join_requests(&p, false).unwrap().is_empty());
}

#[test]
fn an_invitation_creates_the_account_with_the_invitations_permissions() {
    let p = pool();
    let token = invite(&p, &[Permission::Playback, Permission::RequestsCreate]);
    let mut closed = provider();
    closed.new_people = NewPeople::Invite;

    let outcome = admitted(
        &p,
        &closed,
        lea(),
        &Intent::SignIn {
            invite: Some(token),
        },
    );

    let Outcome::SignedIn { user_id, created } = outcome else {
        panic!("expected an account, got {outcome:?}");
    };
    assert!(created);
    let user = db::user_by_id(&p, &user_id).unwrap().unwrap();
    assert_eq!(
        user.permissions,
        [Permission::Playback, Permission::RequestsCreate]
    );
    assert!(db::get_invite(&p, "invite-token").unwrap().unwrap().used);
}

#[test]
fn a_spent_or_unknown_invitation_is_refused() {
    let p = pool();
    let intent = Intent::SignIn {
        invite: Some("made-up".into()),
    };

    let outcome = admitted(&p, &provider(), lea(), &intent);

    assert_eq!(outcome, Outcome::Refused(Refusal::InviteInvalid));
    assert_eq!(db::user_count(&p).unwrap(), 0);
}

#[test]
fn an_account_that_signs_in_with_an_invitation_in_hand_leaves_it_unspent() {
    let p = pool();
    let token = invite(&p, &[Permission::Playback]);
    let user = member(&p, "lea@test.dev", "lea");
    link(&p, &user, &lea()).unwrap();

    admitted(
        &p,
        &provider(),
        lea(),
        &Intent::SignIn {
            invite: Some(token),
        },
    );

    assert!(!db::get_invite(&p, "invite-token").unwrap().unwrap().used);
}

#[test]
fn a_person_outside_the_required_groups_is_refused_even_with_an_account() {
    let p = pool();
    let user = member(&p, "lea@test.dev", "lea");
    link(&p, &user, &lea()).unwrap();
    let mut strict = provider();
    strict.required_groups = vec!["admins".into()];

    let outcome = admitted(&p, &strict, lea(), &signing_in());

    assert_eq!(outcome, Outcome::Refused(Refusal::Group));
}

#[test]
fn a_provider_with_no_email_to_give_cannot_create_an_account() {
    let p = pool();
    let mut anonymous = lea();
    anonymous.person.email = None;

    let outcome = admitted(&p, &provider(), anonymous, &signing_in());

    assert_eq!(outcome, Outcome::Refused(Refusal::NoEmail));
}
