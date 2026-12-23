use std::io::Cursor;
use std::process::Stdio;

use axum::http::StatusCode;
use axum::response::Response;
use kroma_media::ffmpeg_gate;
use kroma_media::offline::Recipe;
use tokio::io::{AsyncReadExt, Chain};
use tokio::process::{Child, ChildStderr, ChildStdout, Command};
use tokio::sync::OwnedSemaphorePermit;

use super::small::require_made;
use crate::api::error::json_error;
use crate::state::SharedState;

/// The remux as it streams: the bytes read before the answer was committed,
/// then the rest of ffmpeg's output.
pub(super) type Remux = Chain<Cursor<Vec<u8>>, ChildStdout>;

const HEAD: usize = 64 * 1024;

struct Exit {
    child: Child,
    stderr: Option<ChildStderr>,
}

struct Started {
    exit: Exit,
    head: Vec<u8>,
    stdout: ChildStdout,
}

pub(super) async fn remux(
    state: &SharedState,
    item_id: &str,
    recipe: Recipe,
) -> Result<Remux, Response> {
    require_made(&recipe).await?;
    let permit = state
        .downloads
        .streamed
        .clone()
        .try_acquire_owned()
        .map_err(|_| {
            json_error(
                StatusCode::SERVICE_UNAVAILABLE,
                "too many downloads in progress, try again later",
            )
        })?;
    let recipe = recipe.without_subtitles().unwrap_or(recipe);
    let started = started(item_id, &recipe).await.map_err(|detail| {
        tracing::warn!(item = %item_id, error = %detail, "download remux produced no output");
        json_error(StatusCode::UNPROCESSABLE_ENTITY, &unconvertible(&detail))
    })?;
    reap(started.exit, permit, item_id.to_owned());
    Ok(Cursor::new(started.head).chain(started.stdout))
}

async fn started(item_id: &str, recipe: &Recipe) -> Result<Started, String> {
    let first = start(recipe).await;
    let Some(software) = recipe.in_software().filter(|_| first.is_err()) else {
        return first;
    };
    tracing::warn!(
        item = %item_id,
        "the encoder device could not remux a download; the CPU does it"
    );
    start(&software).await
}

// Waits for the first bytes before committing to a `200`: every structural
// failure is decided in the muxer's init, and past the status line a truncated
// body would be stored as a finished download.
async fn start(recipe: &Recipe) -> Result<Started, String> {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(recipe.args())
        .arg("pipe:1")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    ffmpeg_gate::behind_playback(cmd.as_std_mut());
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("ffmpeg spawn failed: {e}"))?;
    let mut stdout = child.stdout.take().ok_or("ffmpeg stdout unavailable")?;
    let mut stderr = child.stderr.take();
    let mut head = vec![0u8; HEAD];
    let filled = stdout.read(&mut head).await.unwrap_or(0);
    if filled == 0 {
        let detail = last_line(stderr.as_mut()).await;
        let _ = child.wait().await;
        return Err(detail);
    }
    head.truncate(filled);
    Ok(Started {
        exit: Exit { child, stderr },
        head,
        stdout,
    })
}

async fn last_line(stderr: Option<&mut ChildStderr>) -> String {
    let mut buf = String::new();
    if let Some(stderr) = stderr {
        let _ = stderr.read_to_string(&mut buf).await;
    }
    buf.lines().last().unwrap_or_default().trim().to_owned()
}

fn unconvertible(detail: &str) -> String {
    match detail {
        "" => "this title could not be converted for download".to_owned(),
        detail => format!("this title could not be converted for download: {detail}"),
    }
}

// The permit rides along so the slot returns when the process is gone, not when
// the handler returns; stderr is drained so a chatty ffmpeg cannot block on a
// full pipe.
fn reap(exit: Exit, permit: OwnedSemaphorePermit, item_id: String) {
    let Exit { mut child, stderr } = exit;
    tokio::spawn(async move {
        let mut detail = String::new();
        if let Some(mut stderr) = stderr {
            let _ = stderr.read_to_string(&mut detail).await;
        }
        if let Ok(status) = child.wait().await {
            if !status.success() {
                let error = detail.trim();
                tracing::warn!(item = %item_id, %status, error, "download remux exited non-zero");
            }
        }
        drop(permit);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_refusal_quotes_ffmpeg_only_when_it_said_something() {
        let silent = unconvertible("");
        let spoken = unconvertible("Invalid data found");

        assert_eq!(silent, "this title could not be converted for download");
        assert_eq!(
            spoken,
            "this title could not be converted for download: Invalid data found"
        );
    }
}
