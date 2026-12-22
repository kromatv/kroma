use kroma_domain::{LibraryScope, Permission};

use super::super::tests::{admitted, lea, member, pool, provider, signing_in};
use super::super::Outcome;
use super::*;

fn approval<'a>(username: Option<&'a str>, libraries: &'a LibraryScope) -> Approval<'a> {
    Approval {
        username,
        permissions: &[Permission::Playback, Permission::RequestsCreate],
        libraries,
    }
}

fn waiting_request(pool: &Pool) -> String {
    admitted(pool, &provider(), lea(), &signing_in());
    db::list_join_requests(pool, false).unwrap().remove(0).id
}

#[test]
fn approving_a_request_creates_the_account_the_identity_then_signs_in_as() {
    let p = pool();
    let request = waiting_request(&p);
    let films = LibraryScope::Only(vec!["films".into()]);

    let approved = approve(&p, &request, &approval(None, &films)).unwrap();

    let Approved::Member(user) = approved else {
        panic!("expected a member, got {approved:?}");
    };
    assert_eq!(user.username, "lea");
    assert_eq!(user.libraries, films);
    assert!(db::list_join_requests(&p, false).unwrap().is_empty());
    assert_eq!(
        admitted(&p, &provider(), lea(), &signing_in()),
        Outcome::SignedIn {
            user_id: user.id.clone(),
            created: false
        }
    );
}

#[test]
fn an_admin_may_name_the_account_and_a_taken_name_is_refused() {
    let p = pool();
    member(&p, "a@test.dev", "taken");
    let request = waiting_request(&p);

    let clash = approve(&p, &request, &approval(Some("taken"), &LibraryScope::All)).unwrap();
    let named = approve(&p, &request, &approval(Some(" Léa "), &LibraryScope::All)).unwrap();

    assert!(matches!(clash, Approved::UsernameTaken));
    assert!(matches!(named, Approved::Member(user) if user.username == "Léa"));
}

#[test]
fn a_request_whose_email_was_taken_meanwhile_is_not_approved() {
    let p = pool();
    let request = waiting_request(&p);
    member(&p, "lea@id.test", "someone");

    let approved = approve(&p, &request, &approval(None, &LibraryScope::All)).unwrap();

    assert!(matches!(approved, Approved::EmailTaken));
    assert_eq!(db::list_join_requests(&p, false).unwrap().len(), 1);
}

#[test]
fn a_declined_or_unknown_request_cannot_be_approved() {
    let p = pool();
    let request = waiting_request(&p);
    db::block_join_request(&p, &request).unwrap();

    let declined = approve(&p, &request, &approval(None, &LibraryScope::All)).unwrap();
    let unknown = approve(&p, "made-up", &approval(None, &LibraryScope::All)).unwrap();

    assert!(matches!(declined, Approved::Gone));
    assert!(matches!(unknown, Approved::Gone));
    assert_eq!(db::user_count(&p).unwrap(), 0);
}

#[test]
fn a_request_whose_identity_found_an_account_meanwhile_is_gone() {
    let p = pool();
    let request = waiting_request(&p);
    let user = member(&p, "lea@test.dev", "lea");
    db::link_identity(&p, &user, &lea().stored("lea")).unwrap();

    let approved = approve(&p, &request, &approval(None, &LibraryScope::All)).unwrap();

    assert!(matches!(approved, Approved::Gone));
    assert_eq!(db::user_count(&p).unwrap(), 1);
    assert!(db::list_join_requests(&p, false).unwrap().is_empty());
}

#[test]
fn an_approved_person_gets_what_the_admin_gave_and_a_blank_name_is_not_one() {
    let p = pool();
    let request = waiting_request(&p);

    let approved = approve(&p, &request, &approval(Some("  "), &LibraryScope::All)).unwrap();

    let Approved::Member(user) = approved else {
        panic!("expected a member, got {approved:?}");
    };
    assert_eq!(user.username, "lea");
    assert_eq!(user.email, "lea@id.test");
    assert_eq!(
        user.permissions,
        [Permission::Playback, Permission::RequestsCreate]
    );
}
