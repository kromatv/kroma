use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use tokio_util::sync::{CancellationToken, WaitForCancellationFutureOwned};

const HOUSE: u128 = u128::MAX << 64;
const STREET: u128 = u128::MAX << 80;
const STREET_V4: u32 = u32::MAX << 8;

/// How many connections this relay holds, in all and from one address, so no
/// address takes the places of everybody else. Once all are held, the network
/// with the most of them gives its newest one to a network with fewer.
#[derive(Debug)]
pub(crate) struct Crowd {
    most: usize,
    most_each: usize,
    held: Mutex<Held>,
}

#[derive(Debug, Default)]
struct Held {
    all: usize,
    so_far: u64,
    houses: HashMap<IpAddr, usize>,
    streets: HashMap<IpAddr, BTreeMap<u64, Seat>>,
    by_size: BTreeSet<(usize, IpAddr)>,
}

#[derive(Debug)]
struct Seat {
    house: IpAddr,
    given_away: CancellationToken,
}

/// One connection's place, free again when it drops.
#[derive(Debug)]
pub(crate) struct Place {
    crowd: Arc<Crowd>,
    street: IpAddr,
    number: u64,
    given_away: CancellationToken,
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
        let (house, street) = (house_of(from), street_of(from));
        let mut held = self.held();
        let here = held.houses.get(&house).copied().unwrap_or(0);
        if here >= self.most_each {
            return None;
        }
        if held.all >= self.most {
            held.give_way_to(street)?;
        }
        let given_away = CancellationToken::new();
        let seat = Seat {
            house,
            given_away: given_away.clone(),
        };
        Some(Place {
            crowd: self.clone(),
            street,
            number: held.sit(street, seat),
            given_away,
        })
    }

    fn held(&self) -> MutexGuard<'_, Held> {
        self.held.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl Held {
    fn sit(&mut self, street: IpAddr, seat: Seat) -> u64 {
        let number = self.so_far;
        self.so_far += 1;
        self.all += 1;
        *self.houses.entry(seat.house).or_default() += 1;
        let seats = self.streets.entry(street).or_default();
        self.by_size.remove(&(seats.len(), street));
        seats.insert(number, seat);
        self.by_size.insert((seats.len(), street));
        number
    }

    fn leave(&mut self, street: IpAddr, number: u64) -> Option<Seat> {
        let seats = self.streets.get_mut(&street)?;
        let seat = seats.remove(&number)?;
        let left = seats.len();
        self.all -= 1;
        self.by_size.remove(&(left + 1, street));
        if left == 0 {
            self.streets.remove(&street);
        } else {
            self.by_size.insert((left, street));
        }
        self.leave_house(seat.house);
        Some(seat)
    }

    fn leave_house(&mut self, house: IpAddr) {
        if let Some(here) = self.houses.get_mut(&house) {
            *here -= 1;
            if *here == 0 {
                self.houses.remove(&house);
            }
        }
    }

    fn give_way_to(&mut self, street: IpAddr) -> Option<()> {
        let here = self.streets.get(&street).map_or(0, BTreeMap::len);
        let (most, fullest) = *self.by_size.last()?;
        if most <= here + 1 {
            return None;
        }
        let newest = *self.streets.get(&fullest)?.last_key_value()?.0;
        self.leave(fullest, newest)?.given_away.cancel();
        Some(())
    }
}

impl Place {
    /// Done once this place has gone to somebody else.
    pub(crate) fn given_away(&self) -> WaitForCancellationFutureOwned {
        self.given_away.clone().cancelled_owned()
    }
}

impl Drop for Place {
    fn drop(&mut self) {
        self.crowd.held().leave(self.street, self.number);
    }
}

fn house_of(from: IpAddr) -> IpAddr {
    match from.to_canonical() {
        IpAddr::V6(v6) => Ipv6Addr::from_bits(v6.to_bits() & HOUSE).into(),
        v4 => v4,
    }
}

fn street_of(from: IpAddr) -> IpAddr {
    match from.to_canonical() {
        IpAddr::V6(v6) => Ipv6Addr::from_bits(v6.to_bits() & STREET).into(),
        IpAddr::V4(v4) => Ipv4Addr::from_bits(v4.to_bits() & STREET_V4).into(),
    }
}

#[cfg(test)]
mod tests;
