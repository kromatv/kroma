use super::*;

async fn search_host(router: Router) -> StubHost {
    let resolve = serve(router, ()).await;
    let (base, token) = resolve().expect("the fake is up");
    StubHost::new().with_point(search::POINT, None, &base, &token)
}

fn any_query() -> Query {
    Query::Text {
        query: "dune".into(),
    }
}

#[tokio::test]
async fn every_indexer_asked_at_once_answers_for_itself_in_the_order_it_was_asked() {
    let host = search_host(Router::new().route(
        "/_port/tv.kroma.indexer/search/search",
        post(|Json(body): Json<Value>| async move {
            let id = body["indexer_id"].as_str().unwrap_or_default().to_string();
            if id == "down" {
                return Json(Err::<Value, String>("tracker down".into()));
            }
            Json(Ok(json!({ "releases": [{ "title": id, "guid": id }], "errors": [] })))
        }),
    ))
    .await;

    let answers = blocking(move || {
        let query = any_query();
        search_all(&host, &[("a", &query), ("down", &query), ("b", &query)])
    })
    .await;

    let [a, down, b] = <[_; 3]>::try_from(answers).expect("one answer per ask");
    assert_eq!(a.unwrap().releases[0].title, "a");
    assert_eq!(down.unwrap_err().to_string(), "tracker down");
    assert_eq!(b.unwrap().releases[0].title, "b");
}

#[tokio::test]
async fn no_indexer_waits_on_another_to_be_asked() {
    let both_here = std::sync::Arc::new(tokio::sync::Barrier::new(2));
    let host = search_host(Router::new().route(
        "/_port/tv.kroma.indexer/search/search",
        post(move |Json(_): Json<Value>| {
            let both_here = both_here.clone();
            async move {
                both_here.wait().await;
                Json(Ok::<_, String>(json!({ "releases": [], "errors": [] })))
            }
        }),
    ))
    .await;

    let answers = blocking(move || {
        let query = any_query();
        search_all(&host, &[("a", &query), ("b", &query)])
    })
    .await;

    assert!(answers.iter().all(Result::is_ok));
}

#[test]
fn nothing_answering_the_point_fails_every_ask_and_says_so() {
    let query = any_query();

    let answers = search_all(&StubHost::new(), &[("a", &query), ("b", &query)]);

    assert_eq!(answers.len(), 2);
    for answer in answers {
        let reason = answer.unwrap_err().to_string();
        assert!(reason.contains(search::POINT), "{reason}");
    }
}
