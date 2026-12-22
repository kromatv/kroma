use std::iter::Peekable;
use std::vec::IntoIter;

use super::token::{tokenize, Token};
use super::{Command, Pipeline, Term};

type Tokens = Peekable<IntoIter<Token>>;

pub(super) fn parse_pipeline(s: &str) -> Result<Pipeline, String> {
    let mut tokens = tokenize(s).into_iter().peekable();
    if tokens.peek().is_none() {
        return Ok(Vec::new());
    }
    commands(&mut tokens)
}

fn commands(tokens: &mut Tokens) -> Result<Pipeline, String> {
    let mut commands = vec![command(tokens)?];
    while tokens
        .next_if(|token| matches!(token, Token::Pipe))
        .is_some()
    {
        commands.push(command(tokens)?);
    }
    Ok(commands)
}

fn command(tokens: &mut Tokens) -> Result<Command, String> {
    let mut terms = Vec::new();
    while let Some(token) = tokens.next_if(|token| matches!(token, Token::Open | Token::Term(_))) {
        terms.push(match token {
            Token::Term(term) => term,
            _ => group(tokens)?,
        });
    }
    if terms.is_empty() {
        return Err("empty command".into());
    }
    Ok(Command { terms })
}

fn group(tokens: &mut Tokens) -> Result<Term, String> {
    let inner = commands(tokens)?;
    match tokens.next() {
        Some(Token::Close) => Ok(Term::Group(inner)),
        _ => Err("missing )".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::super::render;
    use super::super::test_support::{ctx, unchanged};

    #[test]
    fn an_empty_action_emits_nothing_but_a_dangling_pipe_is_an_error() {
        // Two different shapes with two different answers, worth stating because
        // they look alike: `{{ }}` PARSES (an empty pipeline, which evaluates to
        // nothing), while `{{ | }}` is a pipe with no command on either side and
        // falls back to the source.
        assert_eq!(render("{{ }}", &ctx()), "");
        unchanged("{{ | }}");
    }

    #[test]
    fn an_unterminated_string_stops_at_the_end_of_its_action() {
        // The action body is split on `}}` before it is tokenized, so an unclosed
        // quote runs to the end of THAT action rather than swallowing the rest of
        // the template - and never indexes past the input.
        assert_eq!(
            render("{{ if eq .Config.sort \"seeders }}&s=1{{ end }}", &ctx()),
            "&s=1",
            "the quote should close at the action boundary",
        );
    }
}
