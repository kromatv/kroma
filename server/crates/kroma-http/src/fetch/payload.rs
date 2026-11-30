use anyhow::{Context, Result};

use crate::multipart::FormPart;

const MULTIPART_BOUNDARY: &str = "kroma-component-form-boundary";

#[derive(Debug, Clone, Copy)]
pub(crate) enum Payload<'a> {
    Empty,
    Bytes(&'a str, &'a [u8]),
    Form(&'a [(&'a str, &'a str)]),
    Multipart(&'a [(&'a str, FormPart<'a>)]),
}

impl Payload<'_> {
    #[cfg_attr(target_family = "wasm", allow(dead_code))]
    pub(crate) fn size(&self) -> u64 {
        match self {
            Payload::Empty => 0,
            Payload::Bytes(_, body) => body.len() as u64,
            Payload::Form(fields) => fields
                .iter()
                .map(|(k, v)| (k.len() + v.len() + 1) as u64)
                .sum(),
            Payload::Multipart(parts) => parts.iter().map(|(_, part)| part.size()).sum(),
        }
    }

    #[cfg_attr(
        all(not(target_family = "wasm"), not(feature = "testing")),
        allow(dead_code)
    )]
    pub(crate) fn encode(&self) -> Result<(Option<String>, Vec<u8>)> {
        Ok(match self {
            Payload::Empty => (None, Vec::new()),
            Payload::Bytes(content_type, body) => (Some(content_type.to_string()), body.to_vec()),
            Payload::Form(fields) => (
                Some("application/x-www-form-urlencoded".to_string()),
                form_urlencoded::Serializer::new(String::new())
                    .extend_pairs(fields.iter())
                    .finish()
                    .into_bytes(),
            ),
            Payload::Multipart(parts) => (
                Some(format!("multipart/form-data; boundary={MULTIPART_BOUNDARY}")),
                multipart_body(parts)?,
            ),
        })
    }
}

fn multipart_body(parts: &[(&str, FormPart<'_>)]) -> Result<Vec<u8>> {
    let mut body = Vec::new();
    for (name, part) in parts {
        body.extend_from_slice(format!("--{MULTIPART_BOUNDARY}\r\n").as_bytes());
        body.extend_from_slice(&part_head(name, part));
        body.extend_from_slice(&part_bytes(part)?);
        body.extend_from_slice(b"\r\n");
    }
    body.extend_from_slice(format!("--{MULTIPART_BOUNDARY}--\r\n").as_bytes());
    Ok(body)
}

fn part_head(name: &str, part: &FormPart<'_>) -> Vec<u8> {
    match part {
        FormPart::Text(_) => {
            format!("Content-Disposition: form-data; name=\"{name}\"\r\n\r\n").into_bytes()
        }
        FormPart::File(path) => {
            let file_name = path.file_name().unwrap_or_default().to_string_lossy();
            format!(
                "Content-Disposition: form-data; name=\"{name}\"; filename=\"{file_name}\"\r\nContent-Type: application/octet-stream\r\n\r\n"
            )
            .into_bytes()
        }
    }
}

fn part_bytes(part: &FormPart<'_>) -> Result<Vec<u8>> {
    match part {
        FormPart::Text(value) => Ok(value.as_bytes().to_vec()),
        FormPart::File(path) => {
            std::fs::read(path).with_context(|| format!("read {}", path.display()))
        }
    }
}
