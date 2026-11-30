//! The `tv.kroma.torrents/vpn` point this module calls: its admin page reads the
//! kill-switch state and the traffic it carried off whichever download engine
//! is running. Every call is `None` when no module answers the point or the
//! call failed, so the page renders without a download engine.

use kroma::host::HostCtx;

pub use contract::{BandwidthAsk, BandwidthView, Range, Seal, VpnStatus};

use contract::vpn::Peer;

pub(crate) mod contract {
    kroma::contract!("tv.kroma.torrents");
}

fn engine(host: &dyn HostCtx) -> Option<Peer> {
    Peer::one(host).ok()
}

pub fn engine_status(host: &dyn HostCtx) -> Option<VpnStatus> {
    engine(host)?.status().ok().flatten()
}

/// Runs the engine's seal check now.
pub fn engine_seal_check(host: &dyn HostCtx) -> Option<Seal> {
    engine(host)?.seal_check().ok().flatten()
}

/// Restarts the engine, after the tunnel's configuration changed under it.
pub fn restart_engine(host: &dyn HostCtx) {
    if let Some(engine) = engine(host) {
        let _ = engine.restart();
    }
}

pub fn engine_bandwidth(host: &dyn HostCtx, range: Range) -> Option<BandwidthView> {
    engine(host)?
        .bandwidth(&BandwidthAsk { range })
        .ok()
        .flatten()
}

#[cfg(test)]
mod tests {
    use kroma::testing::{Fake, StubHost};

    use super::contract::vpn::{method, Point};
    use super::*;

    fn seal() -> Seal {
        Seal {
            sealed: false,
            error: Some("the bridge is down".into()),
            ..Seal::default()
        }
    }

    async fn engine_answering() -> StubHost {
        Fake::<Point>::new()
            .answers::<method::Status>(|_| {
                Ok(Some(VpnStatus {
                    connected: true,
                    exit_ip: Some("203.0.113.7".into()),
                    paused: false,
                }))
            })
            .answers::<method::SealCheck>(|_| Ok(Some(seal())))
            .answers::<method::Restart>(|_| Ok(Some(true)))
            .answers::<method::Bandwidth>(|ask| {
                Ok(Some(BandwidthView {
                    range: ask.range,
                    step_secs: 3600,
                    ..BandwidthView::default()
                }))
            })
            .serve(StubHost::new())
            .await
    }

    #[test]
    fn nothing_answering_the_engine_point_is_none_and_not_a_failure() {
        let host = StubHost::new();

        assert_eq!(engine_status(&host), None);
        assert!(engine_seal_check(&host).is_none());
        assert_eq!(engine_bandwidth(&host, Range::default()), None);
        restart_engine(&host);
    }

    #[tokio::test]
    async fn the_engine_s_answers_reach_the_page_as_it_sent_them() {
        let host = engine_answering().await;

        let (status, seal, bandwidth) = kroma::tokio::task::spawn_blocking(move || {
            restart_engine(&host);
            (
                engine_status(&host),
                engine_seal_check(&host),
                engine_bandwidth(&host, Range::default()),
            )
        })
        .await
        .unwrap();

        assert_eq!(status.unwrap().exit_ip.as_deref(), Some("203.0.113.7"));
        assert_eq!(seal.unwrap().error.as_deref(), Some("the bridge is down"));
        assert_eq!(bandwidth.unwrap().step_secs, 3600);
    }
}
