use crate::db;
use crate::services::reco::genre::COMEDY;
use crate::state::SharedState;
use crate::test_support::test_state;

pub(super) const HOUR: i64 = 3_600;
pub(super) const DAY: i64 = 24 * HOUR;

/// A house whose Ann watched five comedies, one an evening, at the hour after
/// the one `at` names.
pub(crate) struct House {
    pub state: SharedState,
    pub ann: String,
}

impl House {
    pub fn at(now: i64, titles: &[(&str, u32)]) -> Self {
        let state = test_state();
        let ann = db::create_user(&state.db, "ann@test.dev", "Ann", "h", &[])
            .unwrap()
            .id;
        state.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t'), ('far','F','movies','/f','t')",
        );
        let house = Self { state, ann };
        for n in 0..5 {
            house.add(&format!("seen-{n}"), COMEDY);
            house.plays(&format!("seen-{n}"), now + HOUR - (n + 1) * DAY);
        }
        for (title, genre) in titles {
            house.add(title, *genre);
        }
        house
    }

    pub fn add(&self, id: &str, genre: u32) {
        self.state.sql(&format!(
            "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
             VALUES ('{id}','movie','The {id}','mkv','lib','t',{})",
            told_by_the_provider(id, genre)
        ));
    }

    pub fn plays(&self, id: &str, at: i64) {
        self.state.sql(&format!(
            "INSERT INTO play_history (id,user_id,item_id,kind,title,started_at,ended_at,watched_ms) \
             VALUES ('p-{id}-{at}','{ann}','{id}','movie','T',{at},{at} + 60,1000); \
             INSERT OR IGNORE INTO watched (user_id,item_id,watched_at) \
             VALUES ('{ann}','{id}',strftime('%Y-%m-%dT%H:%M:%SZ', {at}, 'unixepoch'))",
            ann = self.ann
        ));
    }

    pub fn suggested(&self) -> Vec<String> {
        db::titles_suggested(&self.state.db)
            .unwrap()
            .into_iter()
            .map(|one| one.title_id)
            .collect()
    }

    pub fn told(&self) -> Vec<db::notifications::StoredNotification> {
        let conn = self.state.db.get().unwrap();
        db::notifications::list_notifications(&conn, &self.ann, 10, false).unwrap()
    }
}

pub(super) fn told_by_the_provider(id: &str, genre: u32) -> String {
    let tmdb_id = id
        .bytes()
        .fold(7, |held: u32, byte| held.wrapping_mul(31) + u32::from(byte));
    format!(
        "'{{\"tmdbId\":{tmdb_id},\"tmdbUrl\":\"x\",\"posterUrl\":\"/api/images/{id}.webp\",\"rating\":7.0,\
         \"genres\":[],\"tmdbGenreIds\":[{genre}]}}'"
    )
}
