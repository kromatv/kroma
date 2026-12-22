use super::*;

#[test]
fn linking_gives_the_identity_to_the_account_and_drops_its_join_request() {
    let p = pool();
    admitted(&p, &provider(), lea(), &signing_in());
    let user = member(&p, "lea@test.dev", "lea");

    let linked = link(&p, &user, &lea()).unwrap();
    let again = link(&p, &user, &lea()).unwrap();

    assert!(linked);
    assert!(again);
    assert!(db::list_join_requests(&p, false).unwrap().is_empty());
    assert_eq!(
        db::list_identities(&p, &user).unwrap()[0].label,
        "lea@id.test"
    );
}

#[test]
fn a_link_flow_that_comes_back_from_the_provider_writes_nothing_yet() {
    let p = pool();
    let user = member(&p, "lea@test.dev", "lea");
    let intent = Intent::Link {
        user_id: user.clone(),
    };

    let outcome = admitted(&p, &provider(), lea(), &intent);

    assert_eq!(
        outcome,
        Outcome::Linking {
            user_id: user.clone(),
            identity: lea()
        }
    );
    assert!(db::list_identities(&p, &user).unwrap().is_empty());
}

#[test]
fn an_identity_that_belongs_to_someone_else_cannot_be_linked() {
    let p = pool();
    let first = member(&p, "a@test.dev", "a");
    let second = member(&p, "b@test.dev", "b");
    link(&p, &first, &lea()).unwrap();

    let linked = link(&p, &second, &lea()).unwrap();

    assert!(!linked);
}

#[test]
fn a_test_reports_the_person_and_admits_nobody() {
    let p = pool();
    let mut strict = provider();
    strict.required_groups = vec!["admins".into()];
    let intent = Intent::Test {
        user_id: "admin".into(),
    };

    let outcome = admitted(&p, &strict, lea(), &intent);

    assert_eq!(
        outcome,
        Outcome::Tested(TestReport {
            person: lea().person,
            admitted: false
        })
    );
    assert_eq!(db::user_count(&p).unwrap(), 0);
    assert!(db::list_join_requests(&p, false).unwrap().is_empty());
}
