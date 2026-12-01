use kroma::host::HostStorage;
use kroma::{Ctx, Host, Jobs};

use crate::{auto, failures, import, on_demand, rss};

pub(crate) fn jobs() -> Jobs {
    Jobs::new()
        .category("acquisition")
        .cron("acquisition.import", "*/5 * * * *", |ctx| run(ctx, import_pass))
        .cron("acquisition.search", "*/15 * * * *", |ctx| run(ctx, search_pass))
        .cron("acquisition.rss", "*/5 * * * *", |ctx| run(ctx, rss_pass))
        .manual(on_demand::ON_DEMAND_JOB, |ctx| run(ctx, on_demand_pass))
        .manual(on_demand::CUTOFF_JOB, |ctx| run(ctx, cutoff_pass))
        .cron("acquisition.match", "30 5 * * *", |ctx| run(ctx, match_pass))
        .cron("acquisition.refresh", "15 */6 * * *", |ctx| run(ctx, refresh_pass))
}

async fn run(ctx: Ctx, pass: fn(&Host) -> anyhow::Result<()>) -> kroma::Result {
    let host = Host::from(ctx);
    kroma::blocking(move || Ok(pass(&host)?)).await
}

fn log(line: String) {
    tracing::info!(target: "acquisition", "{line}");
}

fn search_pass<S: HostStorage>(host: &S) -> anyhow::Result<()> {
    auto::auto_search_pass(host, &log, &|| false)?;
    Ok(())
}

fn on_demand_pass<S: HostStorage>(host: &S) -> anyhow::Result<()> {
    on_demand::drain_queue(host, &log)?;
    Ok(())
}

fn cutoff_pass<S: HostStorage>(host: &S) -> anyhow::Result<()> {
    on_demand::sweep_cutoff(host, &log)?;
    Ok(())
}

fn rss_pass<S: HostStorage>(host: &S) -> anyhow::Result<()> {
    rss::rss_pass(host, &log)?;
    Ok(())
}

fn import_pass<S: HostStorage>(host: &S) -> anyhow::Result<()> {
    import::import_pass(host, &log)?;
    failures::failure_pass(host, &log)?;
    Ok(())
}

fn match_pass<S: HostStorage>(host: &S) -> anyhow::Result<()> {
    kroma_module_sdk::requests::lifecycle::availability_pass(host)?;
    let cleared = import::empty_recycle_bin(host);
    if cleared > 0 {
        tracing::info!(target: "acquisition", "cleared {cleared} file(s) from the recycle bin");
    }
    Ok(())
}

fn refresh_pass<S: HostStorage>(host: &S) -> anyhow::Result<()> {
    kroma_module_sdk::requests::lifecycle::refresh_pass(host)?;
    Ok(())
}

#[cfg(test)]
mod tests;
