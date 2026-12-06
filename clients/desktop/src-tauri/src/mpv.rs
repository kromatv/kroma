// Native mpv playback for the Steam Deck shell: the mpv BINARY (not libmpv)
// driven over its JSON IPC socket, rendering into the plane (plane.rs) inside
// the app window.

mod ipc;
mod launch;
mod runtime_dir;

use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::process::Child;
use std::sync::Mutex;

use serde_json::json;
use tauri::{AppHandle, Emitter, Manager};

pub use ipc::{binary_command, binary_load, binary_status};

use ipc::pump_events;
use launch::{kill_tree, mpv_binary, start_mpv};
use runtime_dir::runtime_dir;

#[derive(Default)]
pub struct MpvState {
    conn: Mutex<Option<UnixStream>>,
    child: Mutex<Option<Child>>,
}

fn socket_path() -> Option<PathBuf> {
    Some(runtime_dir()?.join("mpv.sock"))
}

fn emit_error(app: &AppHandle, reason: &str) {
    eprintln!("KROMA: mpv unavailable ({reason})");
    let _ = app.emit("mpv://error", json!({ "reason": reason }));
}

/// Call once at setup; failures are logged, not fatal (the UI still runs).
pub fn spawn(app: AppHandle) {
    std::thread::spawn(move || {
        let Some(read_half) = connect(&app) else {
            return;
        };
        pump_events(&app, read_half);
        finish(&app);
    });
}

fn connect(app: &AppHandle) -> Option<UnixStream> {
    let Some(sock) = socket_path() else {
        emit_error(app, "socket-error");
        return None;
    };
    let stream = launched(app, &sock)?;
    let read_half = match stream.try_clone() {
        Ok(s) => s,
        Err(e) => {
            eprintln!("KROMA: could not clone mpv IPC socket: {e}");
            emit_error(app, "socket-error");
            return None;
        }
    };
    if let Some(state) = app.try_state::<MpvState>() {
        *state.conn.lock().unwrap() = Some(stream);
    }
    Some(read_half)
}

fn plane_window(app: &AppHandle) -> Option<u64> {
    let wid = app
        .try_state::<crate::plane::PlaneState>()
        .and_then(|plane| plane.xid());
    if wid.is_none() {
        eprintln!("KROMA: no X11 plane to embed mpv into; it opens its own window");
    }
    wid
}

fn launched(app: &AppHandle, sock: &Path) -> Option<UnixStream> {
    let (child, stream) = match start_mpv(&mpv_binary(), sock, plane_window(app)) {
        Ok(v) => v,
        Err(reason) => {
            if reason == "socket-timeout" {
                eprintln!("KROMA: mpv IPC socket never appeared at {}", sock.display());
            }
            emit_error(app, reason);
            return None;
        }
    };
    if let Some(state) = app.try_state::<MpvState>() {
        *state.child.lock().unwrap() = Some(child);
    }
    Some(stream)
}

fn finish(app: &AppHandle) {
    if let Some(state) = app.try_state::<MpvState>() {
        *state.conn.lock().unwrap() = None;
    }
    let _ = app.emit("mpv://exited", ());
}

/// Call on app exit: Tauri does not reap children.
pub fn shutdown(state: &MpvState) {
    if let Some(mut child) = state.child.lock().unwrap().take() {
        kill_tree(&mut child);
    }
    if let Some(sock) = socket_path() {
        let _ = std::fs::remove_file(sock);
    }
}
