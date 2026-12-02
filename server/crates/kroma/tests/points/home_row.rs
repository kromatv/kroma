use kroma::points::{HomePage, HomeRow, HomeRowAsk, HomeRows, Words, home_row};
use kroma::testing::{blocking, conformance};
use kroma::{Ctx, Result};

use crate::support;

struct Tonight;

impl home_row::Provider for Tonight {
    async fn rows(&self, _ctx: Ctx, ask: HomeRowAsk) -> Result<HomeRows> {
        if ask.page != HomePage::Home {
            return Ok(HomeRows::default());
        }
        let ids = vec![format!("for-{}", ask.user_id)];
        let reason = Words {
            key: "rows.tonightWhy".into(),
            params: [("count".into(), ids.len().into())].into(),
        };
        Ok(HomeRows {
            rows: vec![HomeRow {
                id: "tonight".into(),
                title: Words {
                    key: "rows.tonight".into(),
                    ..Words::default()
                },
                reason: Some(reason),
                ids,
            }],
        })
    }
}

#[tokio::test]
async fn a_provider_written_as_the_guide_shows_answers_the_core_with_its_rows() {
    let host = support::answering(home_row::POINT, home_row::provide(Tonight)).await;
    let ask = HomeRowAsk {
        user_id: "u-1".into(),
        locale: "en".into(),
        page: HomePage::Home,
        limit: 2,
    };

    let answers = blocking(move || {
        home_row::Peer::all(&host)
            .iter()
            .map(|peer| peer.rows(&ask))
            .collect::<Vec<_>>()
    })
    .await;

    let rows = answers.into_iter().next().unwrap().unwrap().rows;
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].ids, ["for-u-1"]);
    assert_eq!(rows[0].reason.as_ref().unwrap().params["count"], 1);
}

#[tokio::test]
async fn a_provider_written_as_the_guide_shows_meets_the_contract() {
    let report = conformance::<home_row::Point>(support::stated(home_row::provide(Tonight))).await;

    assert!(report.failures().is_empty(), "{report:?}");
}
