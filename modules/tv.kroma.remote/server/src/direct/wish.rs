//! What the admin asks of the direct way in.

use kroma::host::HostCtx;

const HTTPS_PORT: u16 = 4443;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Wish {
    Off,
    HttpsOff,
    Open(u16),
}

impl Wish {
    pub(crate) fn of(host: &dyn HostCtx) -> Self {
        if !host.setting_bool("remoteDirect", false) {
            return Self::Off;
        }
        if !host.setting_bool("httpsEnabled", false) {
            return Self::HttpsOff;
        }
        let port = u16::try_from(host.setting_i64("httpsPort", HTTPS_PORT.into()))
            .ok()
            .filter(|port| *port > 0);
        Self::Open(port.unwrap_or(HTTPS_PORT))
    }
}
