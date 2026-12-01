use super::*;

#[test]
fn a_route_reads_its_extractors_path_permission_and_body() {
    let item = "pub(crate) async fn put(ctx: Ctx, maybe: Option<User>, me: User, rest: String, body: kroma::Body) {}";

    let out = route("PUT", r#""/x/{*rest}", requires = "a.b""#, item);

    assert_eq!(
        out,
        concat!(
            "pub(crate)asyncfnput(ctx:Ctx,maybe:Option<User>,me:User,rest:String,body:kroma::Body){}",
            "#[doc(hidden)]pub(crate)fn__kroma_route_put()->::kroma::__private::Route{",
            "asyncfnanswer(__kroma_arg0:Ctx,__kroma_arg1:Option<User>,__kroma_arg2:User,",
            "::kroma::axum::extract::Path((rest,)):::kroma::axum::extract::Path<(String,)>,",
            "::kroma::axum::Json(__kroma_arg4):::kroma::axum::Json<kroma::Body>)->::kroma::axum::response::Response{",
            "iflet::core::result::Result::Err(denied)=__kroma_arg2.require(::kroma::__private::Permission::AB){",
            "return::kroma::axum::response::IntoResponse::into_response(denied);}",
            "::kroma::__private::Answer::answer(put(__kroma_arg0,__kroma_arg1,__kroma_arg2,rest,__kroma_arg4).await)}",
            "::kroma::__private::Route::new(::kroma::__private::Spec{name:\"put\",method:\"PUT\",path:\"/x/{*rest}\",",
            "requires:::core::option::Option::Some(\"a.b\"),params:::std::vec![::kroma::__private::param::<String>(\"rest\")],",
            "body:::kroma::__private::body::<kroma::Body>(),answer:<()as::kroma::__private::Answer>::describe,},",
            "::kroma::axum::routing::put(answer))}",
        )
    );
}

#[test]
fn a_permission_without_a_user_argument_extracts_one() {
    let out = route(
        "DELETE",
        r#""/notes", requires = "settings.manage""#,
        "async fn clear() -> Cleared {}",
    );

    assert!(
        out.contains("asyncfnanswer(__kroma_user:::kroma::User)"),
        "{out}"
    );
    assert!(
        out.contains("__kroma_user.require(::kroma::__private::Permission::SettingsManage)"),
        "{out}"
    );
}

#[test]
fn path_parameters_are_extracted_in_path_order() {
    let out = route(
        "GET",
        r#""/{a}/{b}""#,
        "async fn p(b: u32, a: String) -> Json<Note> {}",
    );

    assert!(
        out.contains("Path((a,b,)):::kroma::axum::extract::Path<(String,u32,)>"),
        "{out}"
    );
    assert!(out.contains("p(b,a).await"), "{out}");
    assert!(
        out.contains(r#"params:::std::vec![::kroma::__private::param::<String>("a"),::kroma::__private::param::<u32>("b")]"#),
        "{out}"
    );
}

#[test]
fn a_route_without_a_body_or_a_permission_says_none() {
    let out = route("GET", r#""/notes""#, "async fn list() -> Vec<Note> {}");

    assert!(
        out.contains("requires:::core::option::Option::None,params:::std::vec![],body:::core::option::Option::None"),
        "{out}"
    );
    assert!(out.contains("::kroma::axum::routing::get(answer)"), "{out}");
}

#[test]
fn only_a_bare_user_ctx_or_optional_user_is_an_extractor() {
    let bodies = [
        "User<X>",
        "User<>",
        "User<'a>",
        "Option",
        "Option<'a>",
        "Option<Ctx>",
        "Option<User<X>>",
        "&User",
    ];

    for ty in bodies {
        let out = route("POST", r#""/x""#, &format!("async fn p(a: {ty}) {{}}"));

        assert!(
            out.contains("::kroma::axum::Json(__kroma_arg0)"),
            "{ty}: {out}"
        );
    }
}

#[test]
fn a_qualified_user_and_ctx_are_extractors() {
    let item =
        "async fn p(a: kroma::User, b: ::kroma::Ctx, c: core::option::Option<crate::User>) {}";

    let out = route("POST", r#""/x""#, item);

    assert!(
        out.contains("answer(__kroma_arg0:kroma::User,__kroma_arg1:::kroma::Ctx,__kroma_arg2:core::option::Option<crate::User>)"),
        "{out}"
    );
}

#[test]
fn routes_mount_each_handler_by_its_hidden_route() {
    let out = collect("list, notes::remove");

    assert_eq!(
        out,
        "::kroma::Routes::new().with(__kroma_route_list()).with(notes::__kroma_route_remove())"
    );
}

#[test]
fn no_routes_mount_nothing() {
    let out = collect("");

    assert_eq!(out, "::kroma::Routes::new()");
}
