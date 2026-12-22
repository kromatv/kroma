use super::expr::parse_pipeline;
use super::lex::{lex, Chunk};
use super::Node;

pub(super) fn parse(input: &str) -> Result<Vec<Node>, String> {
    let chunks = lex(input);
    let mut parser = Parser {
        chunks: chunks.iter(),
    };
    match parser.sequence()? {
        (nodes, Stop::Input) => Ok(nodes),
        (_, stop) => Err(format!("unexpected {stop:?}")),
    }
}

#[derive(Debug)]
enum Stop {
    Else,
    End,
    Input,
}

struct Parser<'a> {
    chunks: std::slice::Iter<'a, Chunk<'a>>,
}

impl Parser<'_> {
    fn sequence(&mut self) -> Result<(Vec<Node>, Stop), String> {
        let mut nodes = Vec::new();
        while let Some(chunk) = self.chunks.next() {
            match chunk {
                Chunk::Text(text) => nodes.push(Node::Text(text.to_string())),
                Chunk::Action(body) => match split_head(body) {
                    ("end", _) => return Ok((nodes, Stop::End)),
                    ("else", _) => return Ok((nodes, Stop::Else)),
                    _ => nodes.push(self.action(body)?),
                },
            }
        }
        Ok((nodes, Stop::Input))
    }

    fn action(&mut self, body: &str) -> Result<Node, String> {
        match split_head(body) {
            ("if" | "with", cond) => self.conditional(cond),
            ("range", expr) => self.range(expr),
            _ => Ok(Node::Action(parse_pipeline(body)?)),
        }
    }

    fn conditional(&mut self, cond: &str) -> Result<Node, String> {
        let cond = parse_pipeline(cond)?;
        let (then, stop) = self.sequence()?;
        let els = match stop {
            Stop::Else => self.until_end()?,
            Stop::End => Vec::new(),
            Stop::Input => return Err("missing end".into()),
        };
        Ok(Node::If { cond, then, els })
    }

    fn range(&mut self, expr: &str) -> Result<Node, String> {
        let expr = parse_pipeline(expr)?;
        let body = self.until_end()?;
        Ok(Node::Range { expr, body })
    }

    fn until_end(&mut self) -> Result<Vec<Node>, String> {
        match self.sequence()? {
            (nodes, Stop::End) => Ok(nodes),
            _ => Err("missing end".into()),
        }
    }
}

// Splits the first bareword off an action body (`if and (x) (y)` -> `("if", "and (x) (y)")`).
fn split_head(body: &str) -> (&str, &str) {
    let body = body.trim();
    match body.find(char::is_whitespace) {
        Some(i) => (&body[..i], body[i..].trim_start()),
        None => (body, ""),
    }
}

#[cfg(test)]
mod tests {
    use super::super::render;
    use super::super::test_support::{ctx, unchanged};

    #[test]
    fn malformed_templates_degrade_to_literal() {
        // Missing {{ end }} -> parse error -> literal source returned.
        let t = "{{ if .Keywords }}open";
        assert_eq!(render(t, &ctx()), t);
        // Unterminated action -> literal.
        assert_eq!(render("a {{ b", &ctx()), "a {{ b");
    }

    #[test]
    fn an_if_without_an_end_is_left_as_written() {
        unchanged("{{ if .Config.freeleech }}&free=1");
    }

    #[test]
    fn a_range_without_an_end_is_left_as_written() {
        unchanged("{{ range .Categories }}&cat={{ . }}");
    }

    #[test]
    fn a_stray_end_or_else_is_left_as_written() {
        unchanged("&x=1{{ end }}");
        unchanged("&x=1{{ else }}&y=2");
    }

    #[test]
    fn an_unbalanced_parenthesis_is_left_as_written() {
        unchanged("{{ if (eq .Config.sort \"seeders\" }}&s=1{{ end }}");
    }

    #[test]
    fn an_else_branch_without_an_end_is_left_as_written() {
        unchanged("{{ if .Config.freeleech }}&free=1{{ else }}&free=0");
    }
}
