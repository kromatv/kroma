use serde_json::Value;

use super::{Connect, Listen, Permissions, MAX_LISTEN_COUNT};

impl Permissions {
    /// The first problem in the block, worded for a module author, or `None`.
    pub fn problem(&self) -> Option<String> {
        let connect = self.net.connect.iter().find_map(Connect::problem);
        let listen = || self.net.listen.iter().find_map(Listen::problem);
        connect.or_else(listen).or_else(|| self.name_problem())
    }

    fn name_problem(&self) -> Option<String> {
        if let Some(bad) = self.run.iter().find(|bin| !is_binary_name(bin)) {
            return Some(format!(
                "run: \"{bad}\" must be a bare binary name, not a path"
            ));
        }
        let bad = self.env.iter().find(|name| !is_env_name(name))?;
        Some(format!(
            "env: \"{bad}\" is not an environment variable name"
        ))
    }
}

impl Connect {
    fn problem(&self) -> Option<String> {
        problem_of("net.connect", &self.purpose, self.fault())
    }

    fn fault(&self) -> Option<String> {
        if self.to.is_empty() {
            return Some("`to` names no destination".into());
        }
        if let Some(bad) = self.to.iter().find(|to| !is_destination(to)) {
            return Some(format!("\"{bad}\" is not a destination"));
        }
        self.ports
            .contains(&0)
            .then(|| "port 0 is not a port".into())
    }
}

impl Listen {
    fn problem(&self) -> Option<String> {
        problem_of("net.listen", &self.purpose, self.fault())
    }

    fn fault(&self) -> Option<String> {
        if !is_port(&self.port) {
            return Some("port must be 1-65535 or setting:<key>".into());
        }
        let count = self.count.unwrap_or(1);
        (!(1..=MAX_LISTEN_COUNT).contains(&count))
            .then(|| format!("count must be 1-{MAX_LISTEN_COUNT}"))
    }
}

fn problem_of(entry: &str, purpose: &str, fault: Option<String>) -> Option<String> {
    if is_purpose(purpose) {
        return fault.map(|fault| format!("{entry} \"{purpose}\": {fault}"));
    }
    Some(format!(
        "{entry}: \"{purpose}\" is not a purpose name (a-z, 0-9, -)"
    ))
}

fn is_port(port: &Value) -> bool {
    match port {
        Value::Number(n) => n.as_u64().is_some_and(|p| (1..=65535).contains(&p)),
        Value::String(s) => s.strip_prefix("setting:").is_some_and(is_setting_key),
        _ => false,
    }
}

fn is_purpose(name: &str) -> bool {
    name.len() <= 32
        && name.starts_with(|c: char| c.is_ascii_lowercase())
        && name.chars().all(is_slug_char)
}

fn is_destination(to: &str) -> bool {
    if to == "public" || to == "lan" {
        return true;
    }
    if let Some(key) = to.strip_prefix("setting:") {
        return is_setting_key(key);
    }
    let host = to.trim_prefix("*.");
    !host.is_empty()
        && host.len() <= 253
        && host.contains('.')
        && host
            .split('.')
            .all(|label| !label.is_empty() && label.chars().all(is_slug_char))
}

fn is_slug_char(c: char) -> bool {
    c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-'
}

fn is_setting_key(key: &str) -> bool {
    !key.is_empty()
        && key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_')
}

fn is_binary_name(bin: &str) -> bool {
    !bin.is_empty() && !bin.contains('/') && bin != "." && bin != ".."
}

fn is_env_name(name: &str) -> bool {
    name.starts_with(|c: char| c.is_ascii_uppercase() || c == '_')
        && name
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_')
}

#[cfg(test)]
mod tests;
