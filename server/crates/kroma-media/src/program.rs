//! One HLS program served out of the engine, whatever it reads: the mode the
//! client's declared decoders settle it on, its media playlist, and the files
//! ffmpeg writes for it.

use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use kroma_module_wire::{AudioStream, VideoStream};
use serde::Deserialize;
use serde_json::json;

use crate::hls::{Asked, Beginning, File, HlsEngine, Refusal, StreamMode};
use crate::json_error::json_error;
use crate::stream::held_body;
use crate::{playlist, ByteMeter, Credential, VideoEngine};

/// What a client says its decoder takes, read off the query of every request for
/// a program. `copy` names the audio codecs it can decode or pass through, so
/// the server can refuse to stream-copy one the device would play silent;
/// `video` does the same for the picture, which would otherwise play black.
/// Absent means no declared capability (the requested mode is trusted); present
/// but empty means the client decodes none, so any copied stream is transcoded.
/// `maxw` / `maxh` are the largest picture its decoder accepts, both axes, and
/// absent leaves the source's own size standing.
#[derive(Debug, Default, Deserialize)]
pub struct ClientDecoders {
    pub copy: Option<String>,
    pub video: Option<String>,
    pub maxw: Option<u32>,
    pub maxh: Option<u32>,
}

/// One session of a program: the mode it is produced in, the second it starts
/// from, and the audio track muxed into it. Each is its own ffmpeg with its own
/// segment URLs.
#[derive(Clone, Copy, Debug)]
pub struct Session {
    pub mode: StreamMode,
    pub anchor: u64,
    pub audio: u32,
}

const BEGINNING: &str = "video/vnd.kroma.beginning";
const PLAYLIST: &str = "application/vnd.apple.mpegurl";
const NO_STORE: &str = "no-store";
const FOREVER: HeaderValue = HeaderValue::from_static("public, max-age=31536000, immutable");

/// One session of a program over the file it plays, for one player.
pub struct Wanted<'a> {
    pub input: &'a str,
    pub session: Session,
    /// Names the player asking, so its own earlier anchor of the program is
    /// taken back rather than left running beside the one it just asked for.
    pub opener: Option<&'a str>,
    /// Carried by every address in the answer.
    pub credential: &'a Credential,
}

/// The first seconds of what is wanted, for a player that shows nothing yet.
pub struct Opening<'a> {
    pub wanted: Wanted<'a>,
    /// Where [`Program::parts`] answers for it, which the player goes on from.
    pub address: &'a str,
    /// Whether it is asked for before anyone pressed Play.
    pub ahead: bool,
}

/// What the engine needs to know about one program to pick its mode and start
/// its ffmpeg. `id` names its sessions, so two programs must never share one.
pub struct Program<'a> {
    pub id: &'a str,
    pub video: Option<&'a VideoStream>,
    pub audio_tracks: &'a [AudioStream],
    pub duration_ms: Option<u64>,
    pub engine: VideoEngine,
    /// How loud speech is in it, in LUFS, where that was measured.
    pub speech: Option<f64>,
}

impl Program<'_> {
    fn frame(&self) -> Option<(u32, u32)> {
        self.video.and_then(|v| v.width.zip(v.height))
    }

    /// The mode whose picture and sound will actually play on the client, for the
    /// `audio`-th track. Both axes are resolved before a caller compares it with
    /// the asked mode, so one answer settles them together.
    pub fn effective_mode(
        &self,
        mode: StreamMode,
        audio: u32,
        declared: &ClientDecoders,
    ) -> StreamMode {
        let selected = self.audio_tracks.iter().find(|t| t.index == audio);
        let decodes = declared.copy.as_deref();
        let played = mode
            .for_client_audio(selected.map(|t| t.codec.as_str()), decodes)
            .for_client_video(
                self.video.map(|v| v.codec.as_str()),
                self.video.and_then(|v| v.bit_depth),
                declared.video.as_deref(),
            )
            .for_client_frame(self.frame(), declared.maxw.zip(declared.maxh));
        match self.engine {
            VideoEngine::Ffmpeg => played.for_two_speakers(),
            VideoEngine::Kv1 => played
                .within_reach(self.frame())
                .for_client_speakers(selected.and_then(|t| t.channels), decodes),
        }
    }

    /// The media playlist of what is `wanted`, starting it over the file when none
    /// runs. The [`Refusal`] says which answer the caller owes the client: a host
    /// already at its re-encode ceiling is worth asking again, a missing playlist
    /// is not.
    pub async fn master<M: ByteMeter>(
        &self,
        engine: &HlsEngine,
        wanted: &Wanted<'_>,
        meter: M,
    ) -> Result<Response, Refusal> {
        let listed = engine.master(self.asked(wanted)).await?;
        Ok(self.answer(engine, wanted, (listed, meter)).await)
    }

    /// [`Self::master`] for a Google Cast TV: [`HlsEngine::stocked`].
    pub async fn stocked<M: ByteMeter>(
        &self,
        engine: &HlsEngine,
        wanted: &Wanted<'_>,
        meter: M,
    ) -> Result<Response, Refusal> {
        let listed = engine.stocked(self.asked(wanted)).await?;
        Ok(self.answer(engine, wanted, (listed, meter)).await)
    }

    /// [`Self::master`] with the opening of the film listed in parts of half a
    /// second.
    pub async fn parts<M: ByteMeter>(
        &self,
        engine: &HlsEngine,
        wanted: &Wanted<'_>,
        meter: M,
    ) -> Result<Response, Refusal> {
        let listed = engine.parts(self.asked(wanted)).await?;
        Ok(self.answer(engine, wanted, (listed, meter)).await)
    }

    /// The first seconds of the film in one answer: the playlist of
    /// [`Self::parts`] under its address, then the init and the first parts it
    /// lists. The name of each file, how many seconds of film it holds and its
    /// size come first, as JSON behind its own length in four bytes.
    pub async fn beginning<M: ByteMeter>(
        &self,
        engine: &HlsEngine,
        opening: &Opening<'_>,
        meter: M,
    ) -> Result<Response, Refusal> {
        let wanted = &opening.wanted;
        let Beginning {
            playlist,
            start,
            files,
        } = match opening.ahead {
            true => engine.ahead(self.asked(wanted)).await?,
            false => engine.beginning(self.asked(wanted)).await?,
        };
        let playlist = playlist::with_credential(&playlist, wanted.credential);
        let mut all = vec![File {
            name: opening.address.to_string(),
            seconds: 0.0,
            bytes: playlist.into_bytes(),
        }];
        all.extend(files);
        let answer = uncached(BEGINNING, vec![packed(&all)], meter);
        Ok(self.told(engine, wanted, (answer, start)).await)
    }

    async fn answer<M: ByteMeter>(
        &self,
        engine: &HlsEngine,
        wanted: &Wanted<'_>,
        ((playlist, start), meter): ((String, f64), M),
    ) -> Response {
        let playlist = playlist::with_credential(&playlist, wanted.credential);
        let answer = uncached(PLAYLIST, vec![playlist.into_bytes()], meter);
        self.told(engine, wanted, (answer, start)).await
    }

    // `X-Hls-Whole` tells a player that a seek needs no new anchor.
    async fn told(
        &self,
        engine: &HlsEngine,
        wanted: &Wanted<'_>,
        (answer, start): (Response, f64),
    ) -> Response {
        let mut answer = timed(answer, start, self.length(engine, wanted.input).await);
        if engine.is_whole(&self.asked(wanted)).await {
            answer.headers_mut().insert("X-Hls-Whole", HeaderValue::from_static("1"));
        }
        answer
    }

    /// `wanted` as the engine takes it.
    pub fn asked<'a>(&'a self, wanted: &Wanted<'a>) -> Asked<'a> {
        let Session {
            mode,
            anchor,
            audio,
        } = wanted.session;
        Asked {
            item_id: self.id,
            input: wanted.input,
            opener: wanted.opener,
            audio,
            mode,
            anchor,
            source: self.frame(),
            engine: self.engine,
            speech: self.speech.filter(|_| self.engine == VideoEngine::Kv1),
        }
    }

    async fn length(&self, engine: &HlsEngine, input: &str) -> Option<u64> {
        match self.duration_ms {
            Some(known) => Some(known),
            None => engine.input_duration_ms(input).await,
        }
    }
}

// `X-Hls-Start` is the real start (the keyframe at-or-before the anchor, where
// `-noaccurate_seek` begins); the client needs it to align clock and subtitles.
// `X-Media-Duration` is the true total length in seconds: without it a client
// missing `durationMs` would size its slider to the growing EVENT playlist's
// live edge.
fn timed(mut answer: Response, start: f64, duration_ms: Option<u64>) -> Response {
    insert_seconds(&mut answer, "X-Hls-Start", start);
    if let Some(ms) = duration_ms.filter(|ms| *ms > 0) {
        insert_seconds(&mut answer, "X-Media-Duration", ms as f64 / 1000.0);
    }
    answer
}

fn packed(files: &[File]) -> Vec<u8> {
    let listed: Vec<_> = files
        .iter()
        .map(|File { name, seconds, bytes }| {
            json!({ "name": name, "seconds": seconds, "size": bytes.len() })
        })
        .collect();
    let contents = json!({ "files": listed }).to_string();
    let length = u32::try_from(contents.len()).unwrap_or(u32::MAX);
    let mut bytes = [&length.to_be_bytes()[..], contents.as_bytes()].concat();
    bytes.extend(files.iter().flat_map(|file| &file.bytes));
    bytes
}

/// A child file (init or media segment) of one session of program `id`.
pub struct Child<'a> {
    pub id: &'a str,
    pub session: Session,
    pub name: &'a str,
}

/// The bytes of `child`. A not-yet-produced segment is polled for until ffmpeg
/// flushes it.
pub async fn file<M: ByteMeter>(engine: &HlsEngine, child: Child<'_>, meter: M) -> Response {
    let Child { id, session, name } = child;
    let Session {
        mode,
        anchor,
        audio,
    } = session;
    let made = engine.pieces(id, (mode, anchor, audio), name).await;
    let Some((pieces, content_type)) = made else {
        return missing();
    };
    let mut answer = uncached(content_type, pieces, meter);
    // Each anchor's URLs are unique, so segment bytes never change; event
    // playlists grow.
    if !name.ends_with(".m3u8") {
        answer.headers_mut().insert(header::CACHE_CONTROL, FOREVER);
    }
    answer
}

/// The second of the title `child` starts at, when it is a media segment.
pub async fn starts_at(engine: &HlsEngine, child: Child<'_>) -> Option<f64> {
    let Session {
        mode,
        anchor,
        audio,
    } = child.session;
    engine
        .starts_at(child.id, (mode, anchor, audio), child.name)
        .await
}

// A segment that has not been produced yet 404s the same way one that was pruned
// does, so the miss must never be cached: the URL becomes valid.
fn missing() -> Response {
    let refused = json_error(StatusCode::NOT_FOUND, "segment not found (session expired?)");
    ([(header::CACHE_CONTROL, NO_STORE)], refused).into_response()
}

fn insert_seconds(resp: &mut Response, name: &'static str, secs: f64) {
    let secs = HeaderValue::from_str(&format!("{secs:.3}"));
    let _ = secs.map(|secs| resp.headers_mut().insert(name, secs));
}

fn uncached<M: ByteMeter>(content_type: &'static str, pieces: Vec<Vec<u8>>, meter: M) -> Response {
    let length: usize = pieces.iter().map(Vec::len).sum();
    Response::builder()
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CONTENT_LENGTH, length)
        .header(header::CACHE_CONTROL, NO_STORE)
        .body(held_body(pieces, meter))
        .unwrap()
}

#[cfg(test)]
mod tests;
