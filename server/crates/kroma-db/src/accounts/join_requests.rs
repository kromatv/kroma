//! Join requests: people a provider vouched for who are waiting for an admin,
//! and the ones an admin declined.

use anyhow::Result;
use rusqlite::{params, Connection, OptionalExtension, Row, TransactionBehavior};

use crate::Pool;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JoinRequest {
    pub id: String,
    pub issuer: String,
    pub subject: String,
    pub username: String,
    pub email: String,
    pub name: Option<String>,
    pub blocked: bool,
    pub created_at: i64,
}

/// What a provider said about the person asking.
pub struct Applicant<'a> {
    pub issuer: &'a str,
    pub subject: &'a str,
    pub username: &'a str,
    pub email: &'a str,
    pub name: Option<&'a str>,
}

/// How filing a request ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Filed {
    New,
    AlreadyWaiting,
    Blocked,
    Full,
}

const COLUMNS: &str = "id,issuer,subject,username,email,name,blocked,created_at";

fn row_to_request(r: &Row) -> rusqlite::Result<JoinRequest> {
    Ok(JoinRequest {
        id: r.get(0)?,
        issuer: r.get(1)?,
        subject: r.get(2)?,
        username: r.get(3)?,
        email: r.get(4)?,
        name: r.get(5)?,
        blocked: r.get(6)?,
        created_at: r.get(7)?,
    })
}

/// What the list allows when someone asks: requests older than
/// `expired_before` are dropped first, so a list nobody reads does not stay
/// full, and `max_waiting` may be open.
pub struct WaitingList {
    pub now: i64,
    pub expired_before: i64,
    pub max_waiting: i64,
}

impl WaitingList {
    fn answer(&self, conn: &Connection, applicant: &Applicant) -> rusqlite::Result<Filed> {
        Ok(match declined(conn, applicant)? {
            Some(true) => Filed::Blocked,
            Some(false) => Filed::AlreadyWaiting,
            None if self.is_full(conn)? => Filed::Full,
            None => Filed::New,
        })
    }

    fn is_full(&self, conn: &Connection) -> rusqlite::Result<bool> {
        let count = "SELECT COUNT(*) FROM join_requests WHERE blocked = 0";
        let waiting: i64 = conn.query_row(count, [], |r| r.get(0))?;
        Ok(waiting >= self.max_waiting)
    }
}

/// Files a request unless the person already has one, was declined, or the
/// list is full.
pub fn file_join_request(
    pool: &Pool,
    applicant: &Applicant,
    list: &WaitingList,
) -> Result<Filed> {
    let mut conn = pool.get()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    tx.execute(
        "DELETE FROM join_requests WHERE blocked = 0 AND created_at < ?1",
        params![list.expired_before],
    )?;
    let filed = list.answer(&tx, applicant)?;
    if filed == Filed::New {
        insert(&tx, applicant, list.now)?;
    }
    tx.commit()?;
    Ok(filed)
}

fn declined(conn: &Connection, applicant: &Applicant) -> rusqlite::Result<Option<bool>> {
    conn.query_row(
        "SELECT blocked FROM join_requests WHERE issuer = ?1 AND subject = ?2",
        params![applicant.issuer, applicant.subject],
        |r| r.get(0),
    )
    .optional()
}

fn insert(conn: &Connection, applicant: &Applicant, now: i64) -> rusqlite::Result<usize> {
    let token = kroma_primitives::random_token();
    conn.execute(
        "INSERT INTO join_requests (id,issuer,subject,username,email,name,blocked,created_at) \
         VALUES (?1,?2,?3,?4,?5,?6,0,?7)",
        params![
            kroma_primitives::short_hash(&format!("join|{token}")),
            applicant.issuer,
            applicant.subject,
            applicant.username,
            applicant.email,
            applicant.name,
            now
        ],
    )
}

/// Oldest first: the waiting ones, or the declined ones when `blocked`.
pub fn list_join_requests(pool: &Pool, blocked: bool) -> Result<Vec<JoinRequest>> {
    pool.query_map(
        &format!(
            "SELECT {COLUMNS} FROM join_requests WHERE blocked = ?1 ORDER BY created_at, rowid"
        ),
        params![blocked],
        row_to_request,
    )
}

pub fn join_request(pool: &Pool, id: &str) -> Result<Option<JoinRequest>> {
    pool.query_optional(
        &format!("SELECT {COLUMNS} FROM join_requests WHERE id = ?1"),
        params![id],
        row_to_request,
    )
}

pub fn is_identity_blocked(pool: &Pool, issuer: &str, subject: &str) -> Result<bool> {
    pool.query_row(
        "SELECT EXISTS (SELECT 1 FROM join_requests WHERE issuer = ?1 AND subject = ?2 AND blocked = 1)",
        params![issuer, subject],
        |r| r.get(0),
    )
}

const BLOCK: &str = "UPDATE join_requests SET blocked = 1 WHERE id = ?1 AND blocked = 0";

/// Declines a waiting request: the row stays, so the identity cannot ask again.
pub fn block_join_request(pool: &Pool, id: &str) -> Result<bool> {
    Ok(pool.execute(BLOCK, params![id])? == 1)
}

/// Removes a request, waiting or declined. Removing a declined one unblocks it.
pub fn delete_join_request(pool: &Pool, id: &str) -> Result<bool> {
    Ok(pool.execute("DELETE FROM join_requests WHERE id = ?1", params![id])? == 1)
}

const SETTLE: &str = "DELETE FROM join_requests WHERE issuer = ?1 AND subject = ?2 AND blocked = 0";

/// Drops the waiting request of an identity that got in another way.
pub fn settle_join_request(pool: &Pool, issuer: &str, subject: &str) -> Result<()> {
    pool.write(SETTLE, params![issuer, subject])
}

#[cfg(test)]
mod tests {
    use super::super::test_support::pool;
    use super::*;

    const ISSUER: &str = "https://id.test";
    const NOW: i64 = 1_000_000;
    const NEVER: i64 = 0;

    fn applicant(subject: &str) -> Applicant<'_> {
        Applicant {
            issuer: ISSUER,
            subject,
            username: "lea",
            email: "lea@id.test",
            name: Some("Léa"),
        }
    }

    fn list(now: i64, expired_before: i64, max_waiting: i64) -> WaitingList {
        WaitingList {
            now,
            expired_before,
            max_waiting,
        }
    }

    fn file(pool: &Pool, subject: &str) -> Filed {
        file_join_request(pool, &applicant(subject), &list(NOW, NEVER, 2)).unwrap()
    }

    #[test]
    fn a_first_request_is_filed_and_listed_with_what_the_provider_said() {
        let p = pool();

        let filed = file(&p, "sub-lea");

        assert_eq!(filed, Filed::New);
        let waiting = list_join_requests(&p, false).unwrap();
        assert_eq!(waiting.len(), 1);
        assert_eq!(
            (waiting[0].issuer.as_str(), waiting[0].subject.as_str()),
            (ISSUER, "sub-lea")
        );
        assert_eq!(waiting[0].email, "lea@id.test");
        assert_eq!(waiting[0].name.as_deref(), Some("Léa"));
        assert_eq!(join_request(&p, &waiting[0].id).unwrap(), Some(waiting[0].clone()));
    }

    #[test]
    fn asking_twice_files_one_request() {
        let p = pool();
        file(&p, "sub-lea");

        let again = file(&p, "sub-lea");

        assert_eq!(again, Filed::AlreadyWaiting);
        assert_eq!(list_join_requests(&p, false).unwrap().len(), 1);
    }

    #[test]
    fn a_full_list_refuses_the_next_person() {
        let p = pool();
        file(&p, "one");
        file(&p, "two");

        let third = file(&p, "three");

        assert_eq!(third, Filed::Full);
    }

    #[test]
    fn a_declined_identity_cannot_ask_again_until_it_is_unblocked() {
        let p = pool();
        file(&p, "sub-lea");
        let id = list_join_requests(&p, false).unwrap().remove(0).id;

        assert!(block_join_request(&p, &id).unwrap());

        assert_eq!(file(&p, "sub-lea"), Filed::Blocked);
        assert!(is_identity_blocked(&p, ISSUER, "sub-lea").unwrap());
        assert!(list_join_requests(&p, false).unwrap().is_empty());
        assert_eq!(list_join_requests(&p, true).unwrap().len(), 1);

        assert!(delete_join_request(&p, &id).unwrap());

        assert!(!is_identity_blocked(&p, ISSUER, "sub-lea").unwrap());
        assert_eq!(file(&p, "sub-lea"), Filed::New);
    }

    #[test]
    fn declined_identities_do_not_count_against_the_waiting_limit() {
        let p = pool();
        file(&p, "one");
        file(&p, "two");
        for request in list_join_requests(&p, false).unwrap() {
            block_join_request(&p, &request.id).unwrap();
        }

        let next = file(&p, "three");

        assert_eq!(next, Filed::New);
    }

    #[test]
    fn a_request_past_its_age_makes_room_and_a_declined_one_is_kept() {
        let p = pool();
        file(&p, "old");
        file(&p, "declined");
        let declined = list_join_requests(&p, false).unwrap().remove(1).id;
        block_join_request(&p, &declined).unwrap();

        let later = list(NOW + 10, NOW + 5, 1);
        let filed = file_join_request(&p, &applicant("new"), &later).unwrap();

        assert_eq!(filed, Filed::New);
        let waiting = list_join_requests(&p, false).unwrap();
        assert_eq!(waiting.len(), 1);
        assert_eq!(waiting[0].subject, "new");
        assert_eq!(list_join_requests(&p, true).unwrap().len(), 1);
    }

    #[test]
    fn settling_drops_a_waiting_request_and_leaves_a_declined_one() {
        let p = pool();
        file(&p, "waiting");
        file(&p, "declined");
        let declined = list_join_requests(&p, false).unwrap().remove(1).id;
        block_join_request(&p, &declined).unwrap();

        settle_join_request(&p, ISSUER, "waiting").unwrap();
        settle_join_request(&p, ISSUER, "declined").unwrap();

        assert!(list_join_requests(&p, false).unwrap().is_empty());
        assert!(is_identity_blocked(&p, ISSUER, "declined").unwrap());
    }
}
