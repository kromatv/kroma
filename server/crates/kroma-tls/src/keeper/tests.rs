use std::path::Path;

use super::*;
use crate::shown::Side;
use crate::testing::{FakeAuthority, own_certificate, shown_to, trusted_as};

const HOME: IpAddr = IpAddr::V4(std::net::Ipv4Addr::new(203, 0, 113, 7));
const MOVED: IpAddr = IpAddr::V4(std::net::Ipv4Addr::new(203, 0, 113, 8));
const NOW: i64 = 1_800_000_000_000;

fn keeper(folder: &Path, authority: &FakeAuthority, shown: &Arc<Shown>) -> Keeper {
    Keeper::new(
        folder.to_path_buf(),
        Authority::new(authority.directory(), folder.join("account.json")),
        shown.clone(),
    )
}

#[tokio::test]
async fn the_address_is_signed_for_and_the_internet_can_check_it() {
    let folder = kroma_testing::temp_dir("tls-signed");
    let shown = own_certificate(folder.path());
    let authority = FakeAuthority::checking("signed", shown.clone());
    let mut keeper = keeper(folder.path(), &authority, &shown);

    let standing = keeper.tend(Some(HOME), NOW).await;

    assert_eq!(
        standing,
        Standing::Signed {
            ip: HOME,
            until_ms: NOW + LIFE_MS
        }
    );
    assert!(trusted_as(&shown, HOME, authority.trusted()));
    assert!(!trusted_as(&shown, MOVED, authority.trusted()));
}
