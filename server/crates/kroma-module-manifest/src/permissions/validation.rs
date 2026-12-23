use serde_json::Value;

use super::{Connect, Listen, Permissions};

impl Permissions {
    /// The first problem in the block, worded for a module author, or `None`.
    pub fn problem(&self) -> Option<String> {
        let connect = self.net.connect.iter().find_map(connect_problem);
        connect
            .or_else(|| self.net.listen.iter().find_map(listen_problem))
            .or_else(|| self.run.iter().find_map(|bin| run_problem(bin)))
            .or_else(|| self.env.iter().find_map(|name| env_problem(name)))
    }
}

fn connect_problem(entry: &Connect) -> Option<String> {
    let purpose = &entry.purpose;
    if !is_purpose(purpose) {
        return Some(format!(
            "net.connect: \"{purpose}\" is not a purpose name (a-z, 0-9, -)"
        ));
    }
    let what = if entry.to.is_empty() {
        "`to` names no destination".to_string()
    } else if let Some(bad) = entry.to.iter().find(|to| !is_destination(to)) {
        format!("\"{bad}\" is not a destination")
    } else if entry.ports.contains(&0) {
        "port 0 is not a port".to_string()
    } else {
        return None;
    };
    Some(format!("net.connect \"{purpose}\": {what}"))
}

fn listen_problem(entry: &Listen) -> Option<String> {
    let purpose = &entry.purpose;
    if !is_purpose(purpose) {
        return Some(format!("net.listen: \"{purpose}\" is not a purpose name"));
    }
    if !is_listen_port(&entry.port) {
        return Some(format!(
            "net.listen \"{purpose}\": port must be 1-65535 or setting:<key>"
        ));
    }
    let most = super::MAX_LISTEN_COUNT;
    let counted = entry.count.is_none_or(|count| (1..=most).contains(&count));
    (!counted).then(|| format!("net.listen \"{purpose}\": count must be 1-{most}"))
}

fn run_problem(bin: &str) -> Option<String> {
    (!is_binary_name(bin)).then(|| format!("run: \"{bin}\" must be a bare binary name, not a path"))
}

fn env_problem(name: &str) -> Option<String> {
    (!is_env_name(name)).then(|| format!("env: \"{name}\" is not an environment variable name"))
}

fn is_listen_port(port: &Value) -> bool {
    match port {
        Value::Number(n) => n.as_u64().is_some_and(|p| (1..=65535).contains(&p)),
        Value::String(s) => s.strip_prefix("setting:").is_some_and(is_setting_key),
        _ => false,
    }
}

fn is_purpose(name: &str) -> bool {
    (1..=32).contains(&name.len())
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
    !name.is_empty()
        && name.starts_with(|c: char| c.is_ascii_uppercase() || c == '_')
        && name
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_')
}
