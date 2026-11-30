pub(super) fn params_of(path: &str) -> Result<Vec<String>, String> {
    if !path.starts_with('/') {
        return Err(format!(
            "a route path starts with `/`, and `{path}` does not"
        ));
    }
    let mut params = Vec::new();
    for segment in path.split('/') {
        let Some(inner) = segment.strip_prefix('{').and_then(|s| s.strip_suffix('}')) else {
            continue;
        };
        let name = inner.strip_prefix('*').unwrap_or(inner);
        if name.is_empty() || params.iter().any(|known| known == name) {
            return Err(format!(
                "`{segment}` in `{path}` is not a parameter of its own"
            ));
        }
        params.push(name.to_string());
    }
    Ok(params)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_path_names_its_parameters_in_order() {
        let params = params_of("/notes/{item}/{id}");

        assert_eq!(params, Ok(vec!["item".to_string(), "id".to_string()]));
    }

    #[test]
    fn a_wildcard_names_the_rest_of_the_path() {
        let params = params_of("/files/{*rest}");

        assert_eq!(params, Ok(vec!["rest".to_string()]));
    }

    #[test]
    fn a_path_without_a_leading_slash_is_refused() {
        let params = params_of("notes");

        assert!(params.is_err());
    }

    #[test]
    fn a_parameter_named_twice_is_refused() {
        let params = params_of("/a/{id}/b/{id}");

        assert!(params.is_err());
    }
}
