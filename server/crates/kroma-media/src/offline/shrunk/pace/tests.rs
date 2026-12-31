use super::*;

const FILM: f64 = 6000.0;
const PART: f64 = 6.0;
const HANDS: usize = 4;
const MORE: Option<Effort> = Some(Effort::More);
/// How many megabits a second of film drawn on the chip has.
const DRAWN: f64 = 2.0;

/// A machine whose hands make `speed` units of work a second each, what the efforts save
/// there, and how many megabits the connection of the phone carries a second.
#[derive(Clone, Copy)]
struct Trip {
    speed: f64,
    saves: Saves,
    line: Option<f64>,
    /// How many seconds of film the video chip draws a second, where it helps.
    chip: Option<f64>,
    /// From when on something else takes half of the machine, and until when.
    busy: [f64; 2],
    /// How many megabits a second of the film's sound has, which stays as it is.
    sound: f64,
}

/// How long the film took to be made, when the phone had all of it, how much of its weight
/// was left, and what became of each part.
#[derive(Default)]
struct Went {
    made: f64,
    had: f64,
    /// For how many seconds there was nothing to carry.
    waited: f64,
    share: f64,
    efforts: Vec<Option<Effort>>,
    /// Which parts were drawn on the chip.
    drawn: Vec<bool>,
}

fn part(megabits: f64) -> Seen {
    Seen { seconds: PART, megabits }
}

fn on(speed: f64) -> Trip {
    Trip { speed, saves: Saves { less: 0.5, more: 0.58 }, line: None, chip: None, busy: [0.0; 2], sound: 0.0 }
}

impl Trip {
    fn over(self, line: f64) -> Self {
        Self { line: Some(line), ..self }
    }

    fn beside(self, chip: f64) -> Self {
        Self { chip: Some(chip), ..self }
    }

    fn sounding(self, sound: f64) -> Self {
        Self { sound, ..self }
    }

    fn busy(self, from: f64, until: f64) -> Self {
        Self { busy: [from, until], ..self }
    }

    fn speed_at(&self, at: f64) -> f64 {
        let [from, until] = self.busy;
        if (from..until).contains(&at) { self.speed / 2.0 } else { self.speed }
    }

    fn with(self, less: f64, more: f64) -> Self {
        Self { saves: Saves { less, more }, ..self }
    }

    fn takes(self, megabits: impl Fn(usize) -> f64) -> Went {
        let parts: Vec<_> = (0..(FILM / PART) as usize).map(|nth| part(megabits(nth))).collect();
        let whole: f64 = parts.iter().map(|part| part.megabits).sum();
        let mut pace = Pace::new(FILM, HANDS);
        let mut free = [0.0_f64; HANDS];
        let mut is_drawn_at = 0.0_f64;
        let mut went = Went::default();
        let [mut kept, mut carried] = [0.0; 2];
        for part in parts {
            let hand = (0..HANDS).min_by(|a, b| f64::total_cmp(&free[*a], &free[*b])).unwrap();
            let after = free[hand];
            let waiting = (is_drawn_at - after).max(0.0);
            let chip = self.chip.map(|speed| Chip { speed, megabits: DRAWN, waiting: waiting * speed });
            let now = Now {
                after: Duration::from_secs_f64(after),
                is_watched: false,
                flow: self.flow(carried, went.had - after),
                chip,
            };
            let way = pace.takes(part, &now);
            let effort = way.effort();
            let took = effort.map_or(0.02, |effort| part.work(effort) / self.speed_at(after));
            let mut now = part.megabits * (1.0 - self.saves.of(effort));
            free[hand] += took;
            let mut is_ready_at = free[hand];
            if way == Way::Drawn {
                now = DRAWN * part.seconds;
                is_drawn_at = is_drawn_at.max(after) + part.seconds / self.chip.unwrap();
                is_ready_at = is_drawn_at;
            }
            let sent = now + self.sound * part.seconds;
            let weighed = Weighed { part, effort, pictures: now, megabits: sent };
            pace.made(&weighed, Duration::from_secs_f64(took));
            kept += now;
            carried += sent;
            went.made = went.made.max(is_ready_at);
            went.waited += (is_ready_at - went.had).max(0.0);
            went.had = went.had.max(is_ready_at) + self.line.map_or(0.0, |line| sent / line);
            went.efforts.push(effort);
            went.drawn.push(way == Way::Drawn);
        }
        went.share = kept / whole;
        went
    }

    // Of `kept` megabits, what the phone still needs `behind` seconds for did not go out.
    fn flow(&self, kept: f64, behind: f64) -> Option<Flow> {
        let line = self.line.filter(|_| kept > 0.0)?;
        Some(Flow { sent: (kept - behind.max(0.0) * line).max(0.0), each_second: line })
    }
}

fn share_of(efforts: &[Option<Effort>], is_meant: impl Fn(Option<Effort>) -> bool) -> f64 {
    efforts.iter().filter(|effort| is_meant(**effort)).count() as f64 / efforts.len() as f64
}

fn uneven(nth: usize) -> f64 {
    20.0 + (nth * 7 % 11) as f64
}

/// A film whose scenes are light for the most part, and a few of them heavy.
fn lively(nth: usize) -> f64 {
    let any = |nth: usize| (nth * 7919 % 1000) as f64 / 1000.0;
    (12.0 + 70.0 * any(nth / 8 + 3).powi(3)) * (0.8 + 0.4 * any(nth))
}

#[test]
fn a_fast_machine_makes_every_part_smaller_but_the_first_ones() {
    let went = on(120.0).takes(|_| 24.0);

    let (first, others) = went.efforts.split_at(40);
    assert!(first.iter().all(Option::is_none) && others.iter().all(Option::is_some));
    assert!(went.made < 240.0, "{}", went.made);
}

#[test]
fn a_slow_machine_is_done_in_time_all_the_same() {
    for speed in [16.0, 27.0, 45.0] {
        let went = on(speed).takes(uneven);

        assert!((200.0..255.0).contains(&went.made), "{speed}: {}", went.made);
        assert!(went.share < 1.0 - speed / 200.0, "{speed}: {}", went.share);
    }
}

#[test]
fn the_heaviest_parts_are_those_made_smaller() {
    let is_heavy = |nth: usize| nth.is_multiple_of(3);

    let went = on(30.0).takes(|nth| if is_heavy(nth) { 60.0 } else { 8.0 });

    let after = went.efforts.iter().enumerate().skip(50);
    let (heavy, others): (Vec<_>, Vec<_>) = after.partition(|(nth, _)| is_heavy(*nth));
    let share = |of: Vec<(usize, &Option<Effort>)>| {
        let efforts: Vec<_> = of.into_iter().map(|(_, effort)| *effort).collect();
        share_of(&efforts, |effort| effort.is_some())
    };
    let (heavy, others) = (share(heavy), share(others));
    assert!(heavy > 0.7 && others < 0.1, "{heavy} and {others}");
}

#[test]
fn a_slow_connection_gets_the_film_as_small_as_it_becomes() {
    let without = on(45.0).takes(uneven);

    let went = on(45.0).over(16.0).takes(uneven);

    assert!(share_of(&went.efforts, |effort| effort == MORE) > 0.95);
    assert!(went.made > without.made * 1.5, "{} and {}", went.made, without.made);
    assert!(went.share < without.share * 0.75, "{} and {}", went.share, without.share);
}

#[test]
fn a_film_is_made_for_as_long_as_the_connection_needs_to_carry_it() {
    for line in [45.0, 80.0, 120.0] {
        let went = on(45.0).over(line).takes(uneven);

        let waited = went.had - went.made;
        assert!(waited < went.had * 0.05, "{line}: made in {}, had in {}", went.made, went.had);
        assert!(went.had < 24_900.0 / line, "{line}: {}", went.had);
    }
}

#[test]
fn a_fast_connection_never_waits_for_the_film_to_become_smaller() {
    for (line, had) in [(240.0, 100.0), (1000.0, 27.0), (4000.0, 9.0)] {
        let went = on(45.0).over(line).takes(uneven);

        assert!(went.had < had, "{line}: {}", went.had);
        assert!(went.waited < 2.0, "{line}: {}", went.waited);
    }
}

#[test]
fn a_film_no_effort_makes_smaller_is_soon_left_as_it_is() {
    let went = on(45.0).with(0.0, 0.0).over(80.0).takes(uneven);

    assert_eq!(went.share, 1.0);
    assert!(share_of(&went.efforts, |effort| effort.is_some()) < 0.2);
}

#[test]
fn more_effort_is_for_the_films_it_saves_much_of() {
    let share_of_more = |more: f64| {
        let went = on(45.0).with(0.5, more).takes(|nth| 3.0 * uneven(nth));
        let taken: Vec<_> = went.efforts.into_iter().filter(Option::is_some).collect();
        share_of(&taken, |effort| effort == MORE)
    };

    let [little, much] = [0.51, 0.75].map(share_of_more);

    assert!(little < 0.15 && much > 0.6, "{little} and {much}");
}

#[test]
fn what_more_effort_saves_of_a_film_is_found_with_the_first_part() {
    let went = on(45.0).takes(uneven);

    let mut taken = went.efforts.iter().flatten();
    assert_eq!(taken.next(), Some(&Effort::More));
}

#[test]
fn the_phone_does_not_wait_where_a_few_heavy_parts_follow_each_other() {
    let heavy_at_times = |nth: usize| if nth % 50 < 5 { 150.0 } else { 16.0 };

    let went = on(16.0).over(40.0).takes(heavy_at_times);

    let carrying = went.share * 29_400.0 / 40.0;
    assert!(went.had < carrying * 1.06, "{} for {carrying}", went.had);
}

#[test]
fn the_phone_does_not_wait_for_a_machine_that_something_else_needs() {
    for (line, had) in [(20.0, 800.0), (40.0, 480.0), (80.0, 275.0)] {
        let went = on(30.0).over(line).busy(200.0, f64::INFINITY).takes(lively);

        assert!(went.waited < went.had * 0.02, "{line}: {} of {}", went.waited, went.had);
        assert!(went.had < had, "{line}: {}", went.had);
    }
}

#[test]
fn the_sound_of_a_film_is_carried_with_its_pictures() {
    for (line, had) in [(40.0, 840.0), (80.0, 465.0)] {
        let went = on(30.0).over(line).sounding(3.0).busy(200.0, f64::INFINITY).takes(lively);

        assert!(went.waited < 0.05, "{line}: {}", went.waited);
        assert!(went.had < had, "{line}: {}", went.had);
    }
}

#[test]
fn one_slow_part_does_not_make_a_machine_slow_but_many_do() {
    let took_by = |took: &mut Took, parts: usize, each: f64| {
        (0..parts).for_each(|_| took.add_work(10.0, 10.0 * each));
        took.each()
    };
    let mut took = Took::default();

    let [before, after_one, after_many] = [(30, 1.0), (1, 4.0), (30, 4.0)].map(|(parts, each)| took_by(&mut took, parts, each));

    assert_eq!(before, 1.0);
    assert!((1.1..1.5).contains(&after_one), "{after_one}");
    assert!((3.9..=4.0).contains(&after_many), "{after_many}");
}

#[test]
fn a_machine_that_is_free_again_makes_more_of_the_film_smaller() {
    let trip = on(30.0).over(20.0);

    let [busy, free_again] = [f64::INFINITY, 200.0].map(|until| trip.busy(0.0, until).takes(lively));

    assert!(free_again.share < busy.share * 0.93, "{} and {}", free_again.share, busy.share);
    assert!(free_again.had < 740.0, "{}", free_again.had);
}

#[test]
fn nothing_is_made_smaller_while_someone_watches() {
    let mut pace = Pace::new(FILM, HANDS);
    let ways = [false, true, false].map(|is_watched| {
        let now = Now { is_watched, ..Now::default() };
        (0..50).map(|_| pace.takes(part(60.0), &now)).filter(|way| *way == Way::Left).count()
    });

    assert!(ways[0] < 50 && ways[2] == 0, "{ways:?}");
    assert_eq!(ways[1], 50);
}

#[test]
fn a_part_without_film_weighs_nothing() {
    let nothing = Seen::of((0.0, 0));

    assert!(!nothing.is_film());
    assert_eq!(Seen::of((2.0, 500_000)), Seen { seconds: 2.0, megabits: 4.0 });
}

#[test]
fn the_chip_makes_the_phone_wait_less_whatever_its_connection() {
    for line in [16.0, 40.0, 160.0] {
        let trip = on(16.0).over(line);
        let without = trip.takes(lively);

        let went = trip.beside(6.0).takes(lively);

        assert!(went.had < without.had * 0.85, "{line}: {} and {}", went.had, without.had);
        assert!(went.share < without.share * 0.8, "{line}: {}", went.share);
        assert!(went.made <= went.had && went.had < went.made * 1.05, "{line}: {}", went.made);
    }
}

#[test]
fn the_chip_draws_the_heaviest_parts_and_is_never_long_without_work() {
    let trip = on(16.0).over(80.0);

    let went = trip.beside(6.0).takes(lively);

    let drawn: Vec<usize> = (0..went.drawn.len()).filter(|nth| went.drawn[*nth]).collect();
    let heavy = drawn.iter().filter(|nth| lively(**nth) > 40.0).count();
    assert!(heavy as f64 > drawn.len() as f64 * 0.8, "{heavy} of {}", drawn.len());
    let busy = drawn.len() as f64 * PART / 6.0;
    assert!(busy > went.made * 0.85, "{busy} of {}", went.made);
}

#[test]
fn a_chip_that_makes_nothing_lighter_draws_nothing() {
    let went = on(120.0).beside(6.0).takes(|_| PART * DRAWN * 0.9);

    assert!(went.drawn.iter().all(|is_drawn| !is_drawn));
}
