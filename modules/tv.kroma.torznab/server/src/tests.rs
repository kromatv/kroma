use std::net::TcpListener;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use kroma::testing::{FakeUpstream, Received};

use super::*;

struct FakeJackett {
    server: FakeUpstream,
    url: String,
}

impl FakeJackett {
    fn routed(route: impl Fn(&str) -> (u16, String) + Send + Sync + 'static) -> Self {
        let server =
            FakeUpstream::new().get("/api", move |call: &Received| route(&raw_query(call)));
        let url = format!("{}/api", server.url());
        Self { server, url }
    }

    fn always(body: &str) -> Self {
        let body = body.to_string();
        Self::routed(move |_| (200, body.clone()))
    }

    fn endpoint(&self) -> Endpoint {
        Endpoint {
            url: self.url.clone(),
            api_key: "secret-key".into(),
            categories: vec![2000, 2040],
            proxy: None,
        }
    }

    fn queries(&self) -> Vec<String> {
        self.server.requests().iter().map(raw_query).collect()
    }
}

fn raw_query(call: &Received) -> String {
    call.url
        .split_once('?')
        .map(|(_, query)| query.to_string())
        .unwrap_or_default()
}

const CAPS_XML: &str = r#"<caps>
      <server title="Jackett" />
      <searching>
        <search available="yes" supportedParams="q" />
        <movie-search available="yes" supportedParams="q,imdbid,tmdbid" />
      </searching>
    </caps>"#;

const ONE_ITEM: &str = r#"<rss xmlns:torznab="http://torznab.com/schemas/2015/feed"><channel><item>
      <title>The.Matrix.1999.1080p</title><guid>g1</guid><link>magnet:?xt=urn:btih:AB</link>
      <torznab:attr name="seeders" value="9" />
    </item></channel></rss>"#;

const NO_ITEMS: &str = r#"<rss><channel><title>Indexer</title></channel></rss>"#;

fn movie_query() -> EngineQuery {
    EngineQuery::Movie {
        tmdb_id: Some(603),
        imdb_id: Some("tt0133093".into()),
        title: "The Matrix".into(),
        year: Some(1999),
    }
}

#[test]
fn caps_are_fetched_with_the_api_key() {
    let jackett = FakeJackett::always(CAPS_XML);
    let got = caps(&jackett.endpoint()).unwrap();
    assert_eq!(got.server_title.as_deref(), Some("Jackett"));
    assert!(got.search_tmdb && got.search_imdb);

    let asked = &jackett.queries()[0];
    assert!(asked.contains("t=caps"), "{asked}");
    // A private Jackett rejects an unauthenticated call outright.
    assert!(asked.contains("apikey=secret-key"), "{asked}");
}

#[test]
fn a_search_stops_at_the_first_attempt_that_returns_anything() {
    // The strongest parameter set the indexer supports comes first; once it
    // answers there is no reason to spend the weaker calls.
    let jackett = FakeJackett::always(ONE_ITEM);
    let caps = Caps {
        search_tmdb: true,
        search_imdb: true,
        ..Caps::default()
    };

    let releases = search(&jackett.endpoint(), &movie_query(), &caps).unwrap();
    assert_eq!(releases.len(), 1);
    assert_eq!(releases[0].title, "The.Matrix.1999.1080p");

    let queries = jackett.queries();
    assert_eq!(queries.len(), 1, "extra attempts were spent: {queries:?}");
    assert!(queries[0].contains("tmdbid=603"), "{}", queries[0]);
    // The configured categories ride along, or the tracker returns its whole
    // catalogue.
    let cats = queries[0].to_ascii_lowercase();
    assert!(
        cats.contains("cat=2000%2c2040") || cats.contains("cat=2000,2040"),
        "{}",
        queries[0]
    );
}

#[test]
fn an_id_that_finds_nothing_falls_through_to_the_next_attempt() {
    // Not every tracker behind Jackett resolves external ids, and an id miss
    // must not hide releases a text query would find.
    let jackett = FakeJackett::routed(|q| {
        if q.contains("t=search") {
            (200, ONE_ITEM.to_string())
        } else {
            (200, NO_ITEMS.to_string())
        }
    });
    let caps = Caps {
        search_tmdb: true,
        search_imdb: true,
        ..Caps::default()
    };

    let releases = search(&jackett.endpoint(), &movie_query(), &caps).unwrap();
    assert_eq!(releases.len(), 1, "the text fallback was never reached");

    let queries = jackett.queries();
    assert_eq!(queries.len(), 3, "{queries:?}");
    assert!(queries[0].contains("tmdbid=603"));
    // Torznab wants the bare number, without the tt prefix.
    assert!(queries[1].contains("imdbid=0133093"), "{}", queries[1]);
    assert!(queries[2].contains("t=search"), "{}", queries[2]);
}

#[test]
fn an_indexer_that_supports_no_ids_is_only_asked_for_text() {
    // Spending an id call on an indexer whose caps say it cannot answer one
    // is a wasted round trip against a tracker that is already slow.
    let jackett = FakeJackett::always(ONE_ITEM);
    let caps = Caps::default();
    search(&jackett.endpoint(), &movie_query(), &caps).unwrap();

    let queries = jackett.queries();
    assert_eq!(queries.len(), 1);
    assert!(queries[0].contains("t=search"), "{}", queries[0]);
    // The year is folded into the free-text query to disambiguate remakes.
    assert!(queries[0].contains("1999"), "{}", queries[0]);
}

#[test]
fn a_genuinely_empty_indexer_is_not_an_error() {
    // "No releases" is a normal answer; erroring would mark a healthy
    // indexer as broken in the admin list.
    let jackett = FakeJackett::always(NO_ITEMS);
    let caps = Caps {
        search_tmdb: true,
        ..Caps::default()
    };
    assert!(search(&jackett.endpoint(), &movie_query(), &caps)
        .unwrap()
        .is_empty());
}

#[test]
fn an_indexer_that_fails_every_attempt_surfaces_the_failure() {
    // Auth and network problems must NOT read as "no releases found" - that
    // is how a misconfigured tracker sits silently broken for weeks.
    let jackett = FakeJackett::routed(|_| {
        (
            200,
            r#"<error code="100" description="Incorrect user credentials" />"#.to_string(),
        )
    });
    let caps = Caps {
        search_tmdb: true,
        search_imdb: true,
        ..Caps::default()
    };
    let err = search(&jackett.endpoint(), &movie_query(), &caps)
        .unwrap_err()
        .to_string();
    assert!(err.contains("credentials"), "{err}");
}

fn hangs_up_on_every_call() -> (Endpoint, Arc<AtomicUsize>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let endpoint = Endpoint {
        url: format!("http://{}/api", listener.local_addr().unwrap()),
        ..Endpoint::default()
    };
    let calls = Arc::new(AtomicUsize::new(0));
    let counted = calls.clone();
    std::thread::spawn(move || {
        for call in listener.incoming() {
            counted.fetch_add(1, Ordering::SeqCst);
            drop(call);
        }
    });
    (endpoint, calls)
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn an_endpoint_that_never_answers_is_asked_once() {
    let caps = Caps {
        search_tmdb: true,
        search_imdb: true,
        ..Caps::default()
    };
    let (endpoint, calls) = hangs_up_on_every_call();

    let found = search(&endpoint, &movie_query(), &caps);

    assert!(found.is_err());
    assert_eq!(calls.load(Ordering::SeqCst), 1);
}

#[test]
fn an_endpoint_that_is_not_there_errors_rather_than_hanging() {
    let endpoint = Endpoint {
        url: "http://127.0.0.1:1/api".into(),
        api_key: String::new(),
        categories: Vec::new(),
        proxy: None,
    };
    assert!(caps(&endpoint).is_err());
}

#[test]
fn an_endpoint_routed_through_a_proxy_never_goes_out_directly() {
    let jackett = FakeJackett::always(CAPS_XML);
    let endpoint = Endpoint {
        url: jackett.url.clone(),
        proxy: Some("127.0.0.1:1".into()),
        ..Endpoint::default()
    };

    assert!(caps(&endpoint).is_err());
    assert!(jackett.queries().is_empty());
}

#[test]
fn an_endpoint_without_a_key_sends_none() {
    // Public Jackett instances take no key, and sending an empty apikey= is
    // rejected by some of them.
    let jackett = FakeJackett::always(CAPS_XML);
    let endpoint = Endpoint {
        url: jackett.url.clone(),
        api_key: String::new(),
        categories: Vec::new(),
        proxy: None,
    };
    caps(&endpoint).unwrap();
    assert!(
        !jackett.queries()[0].contains("apikey"),
        "{}",
        jackett.queries()[0]
    );
}

#[test]
fn caps_then_search_is_one_probe_and_one_query() {
    let jackett = FakeJackett::routed(|q| {
        if q.contains("t=caps") {
            (200, CAPS_XML.to_string())
        } else {
            (200, ONE_ITEM.to_string())
        }
    });

    let caps = caps(&jackett.endpoint()).unwrap();
    assert_eq!(caps.server_title.as_deref(), Some("Jackett"));
    assert!(caps.search_tmdb && caps.search_imdb);

    let releases = search(&jackett.endpoint(), &movie_query(), &caps).unwrap();
    assert_eq!(releases.len(), 1);
    assert_eq!(releases[0].title, "The.Matrix.1999.1080p");
    assert!(
        jackett.queries()[1].contains("tmdbid=603"),
        "{}",
        jackett.queries()[1]
    );
}
