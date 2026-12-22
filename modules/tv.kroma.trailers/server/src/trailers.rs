mod download;
mod video_id;
mod visitors;
mod work;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use anyhow::{anyhow, bail, Result};
use kroma::points::TrailerFetched;

use crate::innertube::{Format, InnerTube, Player, Refused};
use crate::profiles::{Client, Profiles, REMOTE};
use crate::web::{Live, Web};
use crate::{mp4, pick};

pub use video_id::VideoId;

use download::Downloads;
use visitors::Visitors;
use work::{Work, STALE_AFTER, TRAILER_FILE};

const MAX_SECONDS: u64 = 15 * 60;
const CHUNK_BYTES: u64 = 10 * 1024 * 1024;

/// Fetches one trailer at a time into the module's own folder, and serves the
/// finished file back in slices.
pub struct Trailers {
    web: Arc<dyn Web>,
    profiles: Profiles,
    visitors: Visitors,
    work: Work,
    chunk_bytes: u64,
    clock: fn() -> Instant,
}

struct Wanted<'a> {
    video: &'a VideoId,
    max_height: u32,
    folder: PathBuf,
}

impl Trailers {
    pub fn new(data_dir: &Path) -> Self {
        Self::with(
            Arc::new(Live),
            data_dir.join("modules").join(kroma::id!()).join("work"),
            CHUNK_BYTES,
        )
    }

    pub(crate) fn with(web: Arc<dyn Web>, work: PathBuf, chunk_bytes: u64) -> Self {
        Self {
            web,
            profiles: Profiles::built_in(),
            visitors: Visitors::default(),
            work: Work::new(work, STALE_AFTER),
            chunk_bytes,
            clock: Instant::now,
        }
    }

    pub fn fetch(&self, video: &VideoId, max_height: u32) -> Result<TrailerFetched> {
        let wanted = Wanted {
            video,
            max_height,
            folder: self.work.prepare(video)?,
        };
        let mut failures = Vec::new();
        let mut found = self.first_working(&wanted, &mut failures);
        if found.is_none() && self.refreshed_profiles() {
            found = self.first_working(&wanted, &mut failures);
        }
        found.ok_or_else(|| {
            let _ = self.work.forget(video);
            anyhow!("no client could fetch {video}: {}", failures.join("; "))
        })
    }

    pub fn read(&self, video: &VideoId, offset: u64, length: u64) -> Result<Vec<u8>> {
        self.work.read(video, offset, length)
    }

    pub fn forget(&self, video: &VideoId) -> Result<()> {
        self.work.forget(video)
    }

    fn refreshed_profiles(&self) -> bool {
        self.profiles
            .refresh_after_failure((self.clock)(), || self.web.profiles(REMOTE))
    }

    fn first_working(
        &self,
        wanted: &Wanted<'_>,
        failures: &mut Vec<String>,
    ) -> Option<TrailerFetched> {
        let video = wanted.video;
        let clients = self
            .profiles
            .clients((self.clock)(), || self.web.profiles(REMOTE));
        for client in &clients {
            let started = Instant::now();
            match self.with_client(client, wanted) {
                Ok(fetched) => {
                    self.profiles.worked(&client.name);
                    announce(video, &fetched, started.elapsed());
                    return Some(fetched);
                }
                Err(error) => {
                    tracing::warn!("trailer {video} failed through {}: {error:#}", client.name);
                    failures.push(format!("{}: {error:#}", client.name));
                }
            }
        }
        None
    }

    fn with_client(&self, client: &Client, wanted: &Wanted<'_>) -> Result<TrailerFetched> {
        let player = self.player(client, wanted.video)?;
        let (picture, sound) = streams(&player, wanted.max_height)?;
        let video = wanted.folder.join("video.mp4");
        let audio = wanted.folder.join("audio.m4a");
        let downloads = Downloads {
            web: &*self.web,
            user_agent: &client.user_agent,
            chunk_bytes: self.chunk_bytes,
        };
        downloads.stream(picture, &video)?;
        downloads.stream(sound, &audio)?;
        let remuxed = mp4::remux(&video, &audio, &wanted.folder.join(TRAILER_FILE))?;
        let _ = fs::remove_file(&video);
        let _ = fs::remove_file(&audio);
        Ok(TrailerFetched {
            bytes: remuxed.bytes,
            duration_ms: remuxed.duration_ms,
            width: remuxed.width,
            height: remuxed.height,
            client: client.name.clone(),
        })
    }

    fn player(&self, client: &Client, video: &VideoId) -> Result<Player> {
        let innertube = InnerTube {
            web: &*self.web,
            client,
        };
        let visitor = match self.visitors.known(&client.name, (self.clock)()) {
            Some(known) => known,
            None => self.new_visitor(&innertube)?,
        };
        match innertube.player(&visitor, video.as_str()) {
            Err(error)
                if matches!(error.downcast_ref::<Refused>(), Some(Refused::NeedsVisitor)) =>
            {
                innertube.player(&self.new_visitor(&innertube)?, video.as_str())
            }
            answered => answered,
        }
    }

    fn new_visitor(&self, innertube: &InnerTube<'_>) -> Result<String> {
        let now = (self.clock)();
        let visitor = innertube.visitor_id()?;
        self.visitors
            .remember(&innertube.client.name, &visitor, now);
        Ok(visitor)
    }
}

fn announce(video: &VideoId, fetched: &TrailerFetched, took: Duration) {
    let seconds = took.as_secs_f32();
    let TrailerFetched {
        client,
        bytes,
        height,
        ..
    } = fetched;
    tracing::info!(
        "trailer {video} ready through {client} in {seconds:.1} s ({bytes} bytes, {height}p)"
    );
}

fn streams(player: &Player, max_height: u32) -> Result<(&Format, &Format)> {
    let length = player.length_seconds();
    if player.video_details.is_live_content || length > MAX_SECONDS {
        bail!("a video of {length} s is not a trailer");
    }
    let formats = &player.streaming_data.adaptive_formats;
    let picture =
        pick::video(formats, max_height).ok_or_else(|| anyhow!("no H.264 picture to take"))?;
    let sound = pick::audio(formats).ok_or_else(|| anyhow!("no original AAC track to take"))?;
    Ok((picture, sound))
}

#[cfg(test)]
mod tests;
