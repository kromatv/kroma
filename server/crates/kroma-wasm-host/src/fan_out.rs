const MOST_FETCHES_AT_ONCE: usize = 16;

pub(crate) fn all<T: Sync, A: Send>(
    asks: &[T],
    answer: impl Fn(&T) -> Result<A, String> + Sync,
) -> Vec<Result<A, String>> {
    std::thread::scope(|threads| {
        let running: Vec<_> = asks
            .iter()
            .map(|ask| threads.spawn(|| answer(ask)))
            .collect();
        running
            .into_iter()
            .map(|call| {
                call.join()
                    .unwrap_or_else(|_| Err("the call panicked".to_string()))
            })
            .collect()
    })
}

pub(crate) fn fetches<T: Sync, A: Send>(
    asks: &[T],
    answer: impl Fn(&T) -> Result<A, String> + Sync,
) -> Vec<Result<A, String>> {
    if asks.len() > MOST_FETCHES_AT_ONCE {
        let refused = format!("more than {MOST_FETCHES_AT_ONCE} fetches at once");
        return asks.iter().map(|_| Err(refused.clone())).collect();
    }
    all(asks, answer)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_fetch_of_a_list_that_fits_is_answered_in_order() {
        let asks: Vec<usize> = (0..MOST_FETCHES_AT_ONCE).collect();

        let answers = fetches(&asks, |ask| Ok(ask * 2));

        assert_eq!(
            answers,
            asks.iter().map(|ask| Ok(ask * 2)).collect::<Vec<_>>()
        );
    }

    #[test]
    fn a_list_of_more_fetches_than_fit_is_refused_whole() {
        let asks: Vec<usize> = (0..=MOST_FETCHES_AT_ONCE).collect();

        let answers = fetches(&asks, |ask| Ok(*ask));

        assert!(answers.iter().all(Result::is_err));
        assert_eq!(answers.len(), asks.len());
    }

    #[test]
    fn a_call_that_panics_is_refused_and_takes_no_other_with_it() {
        let answers = all(&[0, 2], |ask| Ok(4 / ask));

        assert_eq!(answers, [Err("the call panicked".to_string()), Ok(2)]);
    }
}
