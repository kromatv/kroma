use std::path::Path;
use std::process::{Command, Stdio};

use kroma_media::ffmpeg_gate::behind_the_disk;

use super::{Asked, Programs};

const GATEWAY_PLACEHOLDER: &str = "{gateway:";

impl Programs {
    pub(super) fn command(&self, binary: &Path, asked: &Asked) -> Command {
        let folder = asked
            .cwd
            .as_deref()
            .map_or(self.module_dir.as_path(), Path::new);
        let loader = |name: &str| name.starts_with("LD_") || name.starts_with("DYLD_");
        let env = asked.env.iter().filter(|(name, _)| !loader(name));
        let mut command = Command::new(binary);
        command
            .env_clear()
            .envs(crate::program_env::inherited(std::env::vars_os()))
            .envs(env.map(|(name, value)| (name, self.with_gateway(value))))
            .args(asked.args.iter().map(|arg| self.with_gateway(arg)))
            .current_dir(folder)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        behind_the_disk(&mut command);
        command
    }

    // The token stays here: a module names the purpose, and what starts is handed
    // a gateway URL the module itself never sees.
    pub(super) fn with_gateway(&self, text: &str) -> String {
        let Some(at) = text.find(GATEWAY_PLACEHOLDER) else {
            return text.to_string();
        };
        let rest = &text[at + GATEWAY_PLACEHOLDER.len()..];
        let Some(end) = rest.find('}') else {
            return text.to_string();
        };
        let url = format!(
            "socks5://{}:{}@{}",
            &rest[..end],
            self.gateway.credential,
            self.gateway.address
        );
        format!("{}{url}{}", &text[..at], &rest[end + 1..])
    }
}
