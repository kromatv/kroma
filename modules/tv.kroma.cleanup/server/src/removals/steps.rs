use std::path::PathBuf;

use kroma::prelude::*;
use kroma::tracing::warn;
use kroma::Host;
use kroma_module_sdk::requests::monitoring::{self, SetAside};
use kroma_recycle::{every_subtitle_of, Bin};

use super::ledger::{self, Entry, State, Waiting};
use super::moves::{self, Stuck};
use crate::keeps::{self, KeepBody};
use crate::space::{self, File};
use crate::titles::Title;
use crate::{bin, matches};

/// Judges `entry` once more, then takes it out of the library. Answers whether
/// a file moved.
pub async fn remove(ctx: &Ctx, entry: &Entry) -> Result<bool> {
    let host = Host::from(ctx.clone());
    let title = &entry.title;
    let Some(bin) = kroma::blocking(move || Ok(bin::usable(&host))).await? else {
        return leave(ctx, entry, (State::Failed, Some("noBin"))).await;
    };
    if !matches::still(ctx, &title.library, &title.item).await? {
        return leave(ctx, entry, (State::Stayed, None)).await;
    }
    take(ctx, entry, &bin).await?;
    Ok(true)
}

async fn leave(ctx: &Ctx, entry: &Entry, why: (State, Option<&str>)) -> Result<bool> {
    ledger::settle(ctx, entry.id, why).await?;
    Ok(false)
}

async fn take(ctx: &Ctx, entry: &Entry, bin: &Bin) -> Result<()> {
    let files = set_aside(ctx, entry).await?;
    if let Err(why) = take_all(ctx, (entry.id, bin), &files).await {
        let title = &entry.title.title;
        warn!(target: "cleanup", title = %title, "a file could not go to the bin: {why}");
        return undo(ctx, entry).await;
    }
    ledger::settle(ctx, entry.id, (State::Removed, None)).await?;
    tidy(ctx, files).await
}

/// Stops monitoring a title and records what puts it back, before any of its
/// files, which this answers, moves.
async fn set_aside(ctx: &Ctx, entry: &Entry) -> Result<Vec<File>> {
    let title = &entry.title;
    let files = space::files_of(ctx, std::slice::from_ref(&title.item)).await?;
    let files = files.into_values().next().unwrap_or_default();
    let measured = files.clone();
    let space = kroma::blocking(move || Ok(space::taken_by(&measured))).await?;
    let aside = stop_monitoring(ctx, title).await?;
    ledger::begin(ctx, entry.id, (space.unwrap_or_default(), aside)).await?;
    Ok(files)
}

async fn stop_monitoring(ctx: &Ctx, title: &Title) -> Result<Option<String>> {
    let Some(reference) = title.reference() else {
        return Ok(None);
    };
    let (host, episodes) = (Host::from(ctx.clone()), title.episodes());
    kroma::blocking(move || {
        let aside = monitoring::set_aside(&host, reference, &episodes)?;
        Ok(Some(serde_json::to_string(&aside)?))
    })
    .await
}

async fn take_all(ctx: &Ctx, (removal, bin): (i64, &Bin), files: &[File]) -> Result<()> {
    for file in files {
        for home in with_subtitles(file.path.clone()).await? {
            let (bin, from) = (bin.clone(), home.clone());
            let taken = kroma::blocking(move || Ok(bin.take(&from)?)).await?;
            let moved = Waiting {
                removal,
                home,
                bin: taken,
            };
            ledger::note_moved(ctx, &moved).await?;
        }
    }
    Ok(())
}

async fn with_subtitles(video: PathBuf) -> Result<Vec<PathBuf>> {
    kroma::blocking(move || {
        let mut all = every_subtitle_of(&video);
        all.push(video);
        Ok(all)
    })
    .await
}

async fn tidy(ctx: &Ctx, files: Vec<File>) -> Result<()> {
    let host = Host::from(ctx.clone());
    kroma::blocking(move || {
        let libraries = host.library_folders().into_iter();
        let roots: Vec<String> = libraries.flat_map(|library| library.folders).collect();
        for file in &files {
            moves::tidy(&file.path, &roots);
        }
        Ok(())
    })
    .await
}

/// Puts back what an unfinished removal had moved. The title is where it was,
/// monitored as it was, unless a file will not go back: it can still be put
/// back by hand from the list of removals.
pub async fn undo(ctx: &Ctx, entry: &Entry) -> Result<()> {
    if bring_home(ctx, entry.id).await?.is_err() {
        return ledger::settle(ctx, entry.id, (State::Removed, Some("notMoved"))).await;
    }
    monitor_again(ctx, entry.id).await?;
    ledger::settle(ctx, entry.id, (State::Failed, Some("notMoved"))).await
}

/// Puts a removed title back where it was, monitored as it was and marked to
/// keep. Answers whether a file moved.
pub async fn give_back(ctx: &Ctx, entry: &Entry) -> Result<bool> {
    if let Err(stuck) = bring_home(ctx, entry.id).await? {
        ledger::reopen(ctx, entry.id, reason_of(stuck)).await?;
        return Ok(false);
    }
    monitor_again(ctx, entry.id).await?;
    let body = KeepBody {
        kind: entry.title.kind.clone(),
        id: entry.title.item.clone(),
        season: None,
    };
    keeps::mark(ctx, &body).await?;
    ledger::settle(ctx, entry.id, (State::Back, None)).await?;
    Ok(true)
}

fn reason_of(stuck: Option<Stuck>) -> &'static str {
    match stuck {
        Some(Stuck::OutOfReach) => "noBin",
        Some(Stuck::Gone) => "gone",
        Some(Stuck::Taken) => "taken",
        None => "notMoved",
    }
}

async fn bring_home(ctx: &Ctx, removal: i64) -> Result<Result<(), Option<Stuck>>> {
    let files = ledger::files_of(ctx, removal).await?;
    kroma::blocking(move || {
        Ok(match moves::still_away(&files) {
            Err(stuck) => Err(Some(stuck)),
            Ok(away) => moves::return_all(&away).map_err(|why| {
                warn!(target: "cleanup", "a file could not leave the bin: {why}");
                None
            }),
        })
    })
    .await
}

async fn monitor_again(ctx: &Ctx, removal: i64) -> Result<()> {
    let Some(aside) = ledger::monitoring_of(ctx, removal).await? else {
        return Ok(());
    };
    let host = Host::from(ctx.clone());
    kroma::blocking(move || {
        let aside: SetAside = serde_json::from_str(&aside)?;
        Ok(monitoring::take_back(&host, &aside)?)
    })
    .await
}
