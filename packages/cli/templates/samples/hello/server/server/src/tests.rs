use kroma::prelude::*;
use kroma::testing::TestApp;

use crate::{Hello, __STRUCT__};

#[kroma::test]
async fn hello_greets_the_person_who_is_signed_in() {
    let app = TestApp::new(__STRUCT__).signed_in(User::fixture().named("sam"));

    let hello: Hello = app.get("/hello").await.json();

    assert_eq!(hello.answer, "hello, sam");
}

#[kroma::test]
async fn hello_answers_nobody_who_is_signed_out() {
    let app = TestApp::new(__STRUCT__);

    app.get("/hello").await.expect(401);
}
