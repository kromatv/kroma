use std::collections::HashMap;
use std::net::{IpAddr, Ipv6Addr};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

const HOUSE: u128 = !(u64::MAX as u128);

/// How many connections this relay holds, in all and from one address, so no
/// address takes the places of everybody else.
#[derive(Debug)]
pub(crate) struct Crowd {
    most: usize,
    most_each: usize,
    held: Mutex<Held>,
}

#[derive(Debug, Default)]
struct Held {
    all: usize,
    from: HashMap<IpAddr, usize>,
}

/// One connection's place, free again when it drops.
#[derive(Debug)]
pub(crate) struct Place {
    crowd: Arc<Crowd>,
    house: IpAddr,
}

impl Crowd {
    pub(crate) fn new(most: usize, most_each: usize) -> Arc<Self> {
        Arc::new(Self {
            most,
            most_each,
            held: Mutex::default(),
        })
    }

    pub(crate) fn admit(self: &Arc<Self>, from: IpAddr) -> Option<Place> {
        let house = house_of(from);
        let mut held = self.held();
        let here = held.from.get(&house).copied().unwrap_or(0);
        if held.all >= self.most || here >= self.most_each {
            return None;
        }
        held.all += 1;
        held.from.insert(house, here + 1);
        Some(Place {
            crowd: self.clone(),
            house,
        })
    }

    fn held(&self) -> MutexGuard<'_, Held> {
        self.held.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl Drop for Place {
    fn drop(&mut self) {
        let mut held = self.crowd.held();
        held.all -= 1;
        if let Some(here) = held.from.get_mut(&self.house) {
            *here -= 1;
            if *here == 0 {
                held.from.remove(&self.house);
            }
        }
    }
}

fn house_of(from: IpAddr) -> IpAddr {
    match from.to_canonical() {
        IpAddr::V6(v6) => Ipv6Addr::from_bits(v6.to_bits() & HOUSE).into(),
        v4 => v4,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ip(text: &str) -> IpAddr {
        text.parse().unwrap()
    }

    #[test]
    fn an_address_holds_so_many_places_and_a_freed_one_is_taken_again() {
        let crowd = Crowd::new(10, 2);
        let first = crowd.admit(ip("81.2.69.160"));
        let _second = crowd.admit(ip("::ffff:81.2.69.160")).unwrap();

        assert!(crowd.admit(ip("81.2.69.160")).is_none());
        assert!(crowd.admit(ip("81.2.69.161")).is_some());
        drop(first);
        assert!(crowd.admit(ip("81.2.69.160")).is_some());
    }

    #[test]
    fn one_ipv6_network_counts_as_one_address() {
        let crowd = Crowd::new(10, 1);
        let _place = crowd.admit(ip("2001:db8:1:2::1")).unwrap();

        assert!(crowd.admit(ip("2001:db8:1:2:ffff::9")).is_none());
        assert!(crowd.admit(ip("2001:db8:1:3::1")).is_some());
    }

    #[test]
    fn everybody_together_holds_so_many_and_nothing_is_left_once_they_go() {
        let crowd = Crowd::new(2, 2);
        let places: Vec<_> = ["81.2.69.160", "81.2.69.161", "81.2.69.162"]
            .map(|from| crowd.admit(ip(from)))
            .into();

        assert!(places[1].is_some() && places[2].is_none());
        drop(places);
        assert_eq!(crowd.held().all, 0);
        assert!(crowd.held().from.is_empty());
    }
}
