/// When each of `shown` or one after it is shown, whichever is first, and when
/// the last of them all stops being shown.
pub(super) fn begins(shown: &[i64], next: Option<i64>) -> Vec<i64> {
    let mut order = shown.to_vec();
    order.sort_unstable();
    let ends = match *order.as_slice() {
        [.., before, last] => last + (last - before).max(1),
        [only] => only + 1,
        [] => 0,
    };
    let mut soonest = next.map_or(ends, |next| next.min(ends));
    let mut begins = vec![soonest];
    for time in shown.iter().rev() {
        soonest = soonest.min(*time);
        begins.push(soonest);
    }
    begins.reverse();
    begins
}

/// A picture is decoded `wait` before the time its place in the order they are
/// shown in gives, never after it is shown, and never before the film begins.
pub(super) fn decoded(shown: &[i64], (next, wait): (Option<i64>, i64)) -> Vec<i64> {
    let mut order = shown.to_vec();
    order.sort_unstable();
    let latest = begins(shown, next);
    let until = latest.last().map_or(0, |ends| ends - wait);
    let each = order.iter().zip(&latest).enumerate();
    let mut decoded: Vec<i64> = each
        .map(|(index, (time, latest))| (time - wait).max(index as i64).min(*latest).max(0))
        .collect();
    decoded.push(until.max(decoded.last().map_or(0, |last| last + 1)));
    decoded
}
