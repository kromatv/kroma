use std::net::IpAddr;
use std::sync::Mutex;

use async_trait::async_trait;

use super::*;
use crate::authority::Herald;
use crate::subject::HostName;
use crate::shown::Side;
use crate::testing::{FakeAuthority, own_certificate, shown_to, trusted_as};

const HOME: IpAddr = IpAddr::V4(std::net::Ipv4Addr::new(203, 0, 113, 7));
const MOVED: IpAddr = IpAddr::V4(std::net::Ipv4Addr::new(203, 0, 113, 8));
const NOW: i64 = 1_800_000_000_000;
const NAME: &str = "abcdefghij234567klmn.kroma.test";
const LIFE_MS: i64 = <IpAddr as Subject>::LIFE_MS;
const RENEW_AFTER_MS: i64 = <IpAddr as Subject>::RENEW_AFTER_MS;
const MINUTE_MS: i64 = 60_000;

struct Home {
    folder: tempfile::TempDir,
    shown: Arc<Shown>,
    authority: FakeAuthority,
}

impl Home {
    fn new(name: &str) -> Self {
        let folder = kroma_testing::temp_dir(&format!("tls-{name}"));
        let shown = own_certificate(folder.path());
        let authority = FakeAuthority::checking(name, shown.clone());
        Self {
            folder,
            shown,
            authority,
        }
    }

    fn keeper(&self) -> Keeper<IpAddr> {
        let folder = self.folder.path();
        let account = folder.join("account.json");
        Keeper::new(
            folder.to_path_buf(),
            Authority::new(self.authority.directory(), account),
            self.shown.clone(),
        )
    }

    fn trusted_at(&self, ip: IpAddr) -> bool {
        trusted_as(&self.shown, &ip.to_string(), self.authority.trusted())
    }
}

fn signed(subject: IpAddr, at_ms: i64) -> Standing<IpAddr> {
    Standing::Signed {
        subject,
        until_ms: at_ms + LIFE_MS,
    }
}

fn retry_of(standing: &Standing<IpAddr>) -> i64 {
    match standing {
        Standing::Failed { retry_ms, .. } => *retry_ms,
        other => panic!("{other:?} is no failure"),
    }
}

#[tokio::test]
async fn the_address_is_signed_for_and_the_internet_can_check_it() {
    let home = Home::new("signed");
    let mut keeper = home.keeper();

    let standing = keeper.tend(Some(HOME), NOW).await;

    assert_eq!(standing, signed(HOME, NOW));
    assert!(home.trusted_at(HOME));
    assert!(!home.trusted_at(MOVED));
}

#[tokio::test]
async fn the_house_keeps_the_certificate_it_knows_and_the_check_is_answered_no_more() {
    let home = Home::new("house");
    let before = shown_to(&home.shown, Side::House, &[]);

    home.keeper().tend(Some(HOME), NOW).await;

    assert_eq!(shown_to(&home.shown, Side::House, &[]), before);
    assert_ne!(shown_to(&home.shown, Side::Internet, &[]), before);
    assert_eq!(
        shown_to(&home.shown, Side::Internet, &[b"acme-tls/1"]),
        None
    );
}

#[tokio::test]
async fn a_restart_shows_the_certificate_it_kept() {
    let home = Home::new("restart");
    home.keeper().tend(Some(HOME), NOW).await;
    home.shown.sign_with(None);

    let standing = home.keeper().tend(Some(HOME), NOW + HOUR_MS).await;

    assert_eq!(standing, signed(HOME, NOW));
    assert_eq!(home.authority.asked("/order"), 1);
    assert!(home.trusted_at(HOME));
}

#[tokio::test]
async fn a_certificate_is_renewed_after_three_days_by_the_same_account() {
    let home = Home::new("renewed");
    let mut keeper = home.keeper();
    keeper.tend(Some(HOME), NOW).await;

    let before = keeper.tend(Some(HOME), NOW + RENEW_AFTER_MS - 1).await;
    let after = keeper.tend(Some(HOME), NOW + RENEW_AFTER_MS).await;

    assert_eq!(before, signed(HOME, NOW));
    assert_eq!(after, signed(HOME, NOW + RENEW_AFTER_MS));
    assert_eq!(home.authority.asked("/order"), 2);
    assert_eq!(home.authority.accounts(), 1);
}

#[tokio::test]
async fn an_account_the_authority_forgot_is_opened_again() {
    let home = Home::new("forgotten");
    let mut keeper = home.keeper();
    keeper.tend(Some(HOME), NOW).await;
    home.authority.forget_accounts();

    let standing = keeper.tend(Some(HOME), NOW + RENEW_AFTER_MS).await;

    assert_eq!(standing, signed(HOME, NOW + RENEW_AFTER_MS));
    assert_eq!(home.authority.accounts(), 2);
}

#[tokio::test]
async fn an_address_the_authority_checked_before_is_signed_for_without_a_new_check() {
    let home = Home::new("remembered");
    home.authority.remember_checks();

    let standing = home.keeper().tend(Some(HOME), NOW).await;

    assert_eq!(standing, signed(HOME, NOW));
    assert_eq!(home.authority.asked("/challenges/1"), 0);
}

#[tokio::test]
async fn an_account_at_one_authority_is_not_used_at_another() {
    let home = Home::new("first");
    home.keeper().tend(Some(HOME), NOW).await;
    let elsewhere = FakeAuthority::checking("second", home.shown.clone());
    let folder = home.folder.path();
    let authority = Authority::new(elsewhere.directory(), folder.join("account.json"));
    let mut keeper = Keeper::new(folder.to_path_buf(), authority, home.shown.clone());

    let standing = keeper.tend(Some(MOVED), NOW).await;

    assert_eq!(standing, signed(MOVED, NOW));
    assert_eq!(elsewhere.accounts(), 1);
}

#[tokio::test]
async fn a_failed_check_is_told_and_tried_again_later_and_later() {
    let home = Home::new("unreachable");
    let mut keeper = home.keeper();
    home.authority.reach(false);

    let first = keeper.tend(Some(HOME), NOW).await;
    let waiting = keeper
        .tend(Some(HOME), NOW + 15 * MINUTE_MS - 1)
        .await;
    let second_at = retry_of(&first);
    let second = keeper.tend(Some(HOME), second_at).await;

    assert_eq!(
        first,
        Standing::Failed {
            why: "the authority could not check the address: \
                  Timeout during connect (likely firewall problem)"
                .into(),
            retry_ms: NOW + 15 * MINUTE_MS,
        }
    );
    assert_eq!(waiting, first);
    assert_eq!(retry_of(&second), second_at + 30 * MINUTE_MS);
    assert_eq!(home.authority.asked("/order"), 2);
}

#[tokio::test]
async fn the_wait_never_grows_past_six_hours() {
    let home = Home::new("patient");
    let mut keeper = home.keeper();
    home.authority.reach(false);

    let mut now = NOW;
    let mut waits = Vec::new();
    for _ in 0..7 {
        let retry_ms = retry_of(&keeper.tend(Some(HOME), now).await);
        waits.push((retry_ms - now) / MINUTE_MS);
        now = retry_ms;
    }

    assert_eq!(waits, [15, 30, 60, 120, 240, 360, 360]);
}

#[tokio::test]
async fn an_address_that_changes_is_signed_for_at_once() {
    let home = Home::new("moved");
    let mut keeper = home.keeper();
    home.authority.reach(false);
    keeper.tend(Some(HOME), NOW).await;
    home.authority.reach(true);

    let standing = keeper.tend(Some(MOVED), NOW + 1).await;

    assert_eq!(standing, signed(MOVED, NOW + 1));
    assert!(home.trusted_at(MOVED));
    assert!(!home.trusted_at(HOME));
}

#[tokio::test]
async fn the_certificate_is_withdrawn_with_the_address() {
    let home = Home::new("withdrawn");
    let mut keeper = home.keeper();
    keeper.tend(Some(HOME), NOW).await;

    let standing = keeper.tend(None, NOW + 1).await;

    assert_eq!(standing, Standing::Idle);
    assert!(!home.trusted_at(HOME));
}

#[tokio::test]
async fn a_certificate_that_cannot_be_renewed_is_shown_until_it_expires() {
    let home = Home::new("expired");
    let mut keeper = home.keeper();
    keeper.tend(Some(HOME), NOW).await;
    home.authority.reach(false);

    let still = keeper.tend(Some(HOME), NOW + LIFE_MS - 1).await;
    let still_trusted = home.trusted_at(HOME);
    let expired = keeper.tend(Some(HOME), NOW + LIFE_MS).await;

    assert_eq!(still, signed(HOME, NOW));
    assert!(still_trusted);
    assert_eq!(retry_of(&expired), NOW + LIFE_MS - 1 + 15 * MINUTE_MS);
    assert!(!home.trusted_at(HOME));
}

#[cfg(unix)]
#[tokio::test]
async fn the_keys_are_readable_by_the_server_alone() {
    use std::os::unix::fs::PermissionsExt;
    let home = Home::new("private");

    home.keeper().tend(Some(HOME), NOW).await;

    for file in ["public.json", "account.json"] {
        let kept = std::fs::metadata(home.folder.path().join(file)).unwrap();
        assert_eq!(kept.permissions().mode() & 0o777, 0o600, "{file}");
    }
}

struct Told(Arc<Mutex<Vec<(String, usize)>>>, Arc<FakeAuthority>);

#[async_trait]
impl Herald for Told {
    async fn asking_from(&self, account: &str) -> Result<()> {
        let told = (account.to_owned(), self.1.asked("/order"));
        self.0.lock().unwrap().push(told);
        Ok(())
    }
}

struct Refusing;

#[async_trait]
impl Herald for Refusing {
    async fn asking_from(&self, _: &str) -> Result<()> {
        anyhow::bail!("the licence service did not answer")
    }
}

fn named() -> Option<HostName> {
    Some(HostName(NAME.into()))
}

#[tokio::test]
async fn a_name_is_signed_for_and_nothing_is_shown_before() {
    let folder = kroma_testing::temp_dir("tls-name");
    let shown = Arc::new(Shown::nothing_yet());
    let ca = FakeAuthority::checking("name", shown.clone());
    let authority = Authority::new(ca.directory(), folder.path().join("account.json"));
    let mut keeper = Keeper::new(folder.path().to_path_buf(), authority, shown.clone());
    let before = shown_to(&shown, Side::Internet, &[]);

    let standing = keeper.tend(named(), NOW).await;

    let until_ms = NOW + HostName::LIFE_MS;
    let subject = HostName(NAME.into());
    assert_eq!(before, None);
    assert_eq!(standing, Standing::Signed { subject, until_ms });
    assert!(trusted_as(&shown, NAME, ca.trusted()));
    assert!(!trusted_as(&shown, "other.kroma.test", ca.trusted()));
}

#[tokio::test]
async fn whoever_answers_for_the_name_is_told_the_account_before_each_order() {
    let folder = kroma_testing::temp_dir("tls-herald");
    let shown = Arc::new(Shown::nothing_yet());
    let ca = Arc::new(FakeAuthority::checking("herald", shown.clone()));
    let told = Arc::new(Mutex::new(Vec::new()));
    let authority = Authority::new(ca.directory(), folder.path().join("account.json"))
        .told_by(Told(told.clone(), ca.clone()));
    let mut keeper = Keeper::new(folder.path().to_path_buf(), authority, shown);

    keeper.tend(named(), NOW).await;
    ca.forget_accounts();
    keeper.tend(named(), NOW + HostName::RENEW_AFTER_MS).await;

    let account = |number| format!("{}/accounts/{number}", ca.origin);
    let expected = [(account(1), 0), (account(1), 1), (account(2), 2)];
    assert_eq!(*told.lock().unwrap(), expected);
}

#[tokio::test]
async fn no_certificate_is_asked_for_a_name_nobody_answers_for() {
    let folder = kroma_testing::temp_dir("tls-refused");
    let shown = Arc::new(Shown::nothing_yet());
    let ca = FakeAuthority::checking("refused", shown.clone());
    let authority = Authority::new(ca.directory(), folder.path().join("account.json"));
    let mut keeper = Keeper::new(
        folder.path().to_path_buf(),
        authority.told_by(Refusing),
        shown,
    );

    let standing = keeper.tend(named(), NOW).await;

    let why = "the licence service did not answer".into();
    let retry_ms = NOW + 15 * MINUTE_MS;
    assert_eq!(standing, Standing::Failed { why, retry_ms });
    assert_eq!(ca.asked("/order"), 0);
}

#[tokio::test]
async fn a_certificate_already_held_is_recalled_without_asking_for_one() {
    let home = Home::new("recalled");
    let unknown = home.keeper().recall(Some(HOME), NOW);
    home.keeper().tend(Some(HOME), NOW).await;
    home.shown.sign_with(None);
    let mut keeper = home.keeper();

    let held = keeper.recall(Some(HOME), NOW + RENEW_AFTER_MS);

    assert_eq!(retry_of(&unknown), 0);
    assert_eq!(held, signed(HOME, NOW));
    assert_eq!(home.authority.asked("/order"), 1);
    assert!(home.trusted_at(HOME));
    assert_eq!(keeper.recall(None, NOW), Standing::Idle);
    assert!(!home.trusted_at(HOME));
}
