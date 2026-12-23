use kroma_sqlite_guest::Connection;

#[test]
fn a_component_no_host_connected_has_no_database() {
    let refused = Connection::open("own.sqlite").unwrap_err();

    assert_eq!(
        refused.to_string(),
        "this component has no database (code 1)"
    );
}
