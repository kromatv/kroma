use std::path::PathBuf;

use kroma::db;
use kroma::domain::Metadata;
use kroma::host::testing::StubHost;
use kroma::host::LibraryFolders;
use kroma::testing::TempDir;
use serde_json::json;

use super::*;

const CATALOGUE: &str = "INSERT INTO libraries (id,name,kind,path,added_at) \
     VALUES ('films','Films','movies','/films','t'), ('series','Series','shows','/series','t');\
     INSERT INTO shows (id,title,library,added_at) VALUES ('s1','breaking bad','series','t');";

struct Library {
    dir: TempDir,
    host: StubHost,
}

impl Library {
    fn empty() -> Self {
        let dir = kroma::testing::temp_dir("organize");
        let folders = |id: &str| LibraryFolders {
            id: id.into(),
            kind: id.into(),
            name: id.into(),
            folders: vec![dir.path().join(id).to_string_lossy().into_owned()],
        };
        let host = StubHost::with_core(kroma::db::testing::temp_pool("organize"))
            .with_libraries(vec![folders("films"), folders("series")])
            .with_setting(
                "namingMovieFile",
                json!("{Movie Title} ({Release Year}) {Quality Full}"),
            )
            .with_setting(
                "namingEpisodeFile",
                json!("{Series Title} - S{season:00}E{episode:00} - {Episode Title}"),
            );
        let library = Self { dir, host };
        library.write(CATALOGUE);
        library
    }

    fn film(&self, title: &str, path: &str) -> &Self {
        self.holds(
            "INSERT INTO items (id,kind,title,year,container,library,added_at) \
             VALUES (?1,'movie',?1,1999,'mkv','films','t')",
            title,
            path,
        )
    }

    fn episode(&self, title: &str, path: &str) -> &Self {
        self.holds(
            "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,episode_title,added_at) \
             VALUES (?1,'episode',?1,'mkv','series','s1',1,2,?1,'t')",
            title,
            path,
        )
    }

    fn holds(&self, item: &str, title: &str, path: &str) -> &Self {
        let file = self.path(path);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(&file, title).unwrap();
        let conn = self.host.db().get().unwrap();
        conn.execute(item, [title]).unwrap();
        conn.execute(
            "INSERT INTO files (id,item_id,abs_path,container,v_codec,v_width) \
             VALUES (?1,?2,?1,'mkv','h264',1920)",
            [&*file.to_string_lossy(), title],
        )
        .unwrap();
        self
    }

    fn write(&self, statement: &str) {
        let conn = self.host.db().get().unwrap();
        conn.execute_batch(statement).unwrap();
    }

    fn path(&self, path: &str) -> PathBuf {
        self.dir.path().join(path)
    }

    fn planned(&self) -> OrganizePlan {
        plan(&self.host).unwrap()
    }

    fn applied(&self) -> OrganizeResult {
        apply(&self.host, &|_| {}).unwrap()
    }

    fn content(&self, path: &str) -> Option<String> {
        std::fs::read_to_string(self.path(path)).ok()
    }
}

fn shown(moves: &[OrganizeMove]) -> Vec<(&str, &str, &str, &str)> {
    moves
        .iter()
        .map(|m| (&*m.title, &*m.kind, &*m.from, &*m.to))
        .collect()
}

#[test]
fn a_file_out_of_place_is_planned_where_the_templates_put_it() {
    let library = Library::empty();
    library.film("The Matrix", "films/the.matrix.1999.1080p.web-dl.mkv");

    let plan = library.planned();

    assert_eq!((plan.total_files, plan.matching), (1, 0));
    assert_eq!(
        shown(&plan.moves),
        [(
            "The Matrix",
            "movie",
            "the.matrix.1999.1080p.web-dl.mkv",
            "The Matrix (1999)/The Matrix (1999) WEBDL-1080p.mkv"
        )]
    );
}

#[test]
fn an_episode_is_named_after_its_show_as_the_catalogue_knows_it() {
    let library = Library::empty();
    library.episode("Pilot", "series/bb/bb.102.mkv");
    let known = Metadata {
        title: Some("Breaking Bad".into()),
        release_date: Some("2008-01-20".into()),
        ..Default::default()
    };
    db::set_show_metadata(library.host.db(), "s1", &known).unwrap();

    let plan = library.planned();

    assert_eq!(
        shown(&plan.moves),
        [(
            "Breaking Bad S01E02",
            "episode",
            "bb/bb.102.mkv",
            "Breaking Bad (2008)/Season 01/Breaking Bad - S01E02 - Pilot.mkv"
        )]
    );
}

#[test]
fn a_film_is_named_after_what_is_known_of_it_and_the_languages_it_speaks() {
    let library = Library::empty();
    library.film("Voyage", "films/v.mkv");
    library.write(r#"UPDATE files SET audio_tracks = '[{"codec":"aac","language":"fre"}]'"#);
    let template = "{Movie Title} {ImdbId} {TmdbId} {MediaInfo AudioLanguages}";
    let host = library.host.clone().with_setting("namingMovieFile", json!(template));

    for (title, named) in [("A Trip to the Moon", "A Trip to the Moon"), (" ", "Voyage")] {
        let known = Metadata {
            title: Some(title.into()),
            imdb_id: Some("tt0000417".into()),
            tmdb_id: 775,
            ..Default::default()
        };
        db::set_item_metadata(host.db(), "Voyage", &known).unwrap();

        let plan = plan(&host).unwrap();

        assert_eq!(
            plan.moves[0].to,
            format!("{named} (1999)/{named} tt0000417 775 [FR].mkv")
        );
    }
}

#[test]
fn an_episode_of_no_known_show_keeps_the_show_its_name_gave() {
    let library = Library::empty();
    library.episode("Pilot", "series/office.102.mkv");
    library.write("UPDATE items SET show_id = NULL, show_title = 'The Office', year = 2005");

    let plan = library.planned();

    assert_eq!(plan.moves[0].title, "The Office S01E02");
    assert_eq!(
        plan.moves[0].to,
        "The Office (2005)/Season 01/The Office - S01E02 - Pilot.mkv"
    );
}

#[test]
fn a_file_nothing_can_be_named_after_is_left_out_of_the_plan() {
    let library = Library::empty();
    library.episode("Pilot", "series/office.102.mkv");
    library.film("Demo", "films/demo.mkv");
    library.write("UPDATE items SET episode = NULL WHERE id = 'Pilot'");
    library.write("UPDATE files SET abs_path = 'demo://1' WHERE item_id = 'Demo'");

    let plan = library.planned();

    assert_eq!((plan.total_files, plan.moves.len()), (0, 0));
}

#[test]
fn a_file_already_in_place_is_counted_and_the_moves_are_in_order() {
    let library = Library::empty();
    library
        .film("Solaris", "films/s.mkv")
        .film("Alien", "films/a.mkv")
        .film("Heat", "films/Heat (1999)/Heat (1999) 1080p.mkv");

    let plan = library.planned();

    let titles: Vec<&str> = plan.moves.iter().map(|m| m.title.as_str()).collect();
    assert_eq!(titles, ["Alien", "Solaris"]);
    assert_eq!((plan.total_files, plan.matching), (3, 1));
}

#[test]
fn applying_the_plan_moves_the_files_clears_their_folders_and_asks_for_a_scan() {
    let library = Library::empty();
    library
        .film("Alien", "films/old/deep/a.mkv")
        .film("Heat", "films/kept/h.mkv");
    std::fs::write(library.path("films/kept/notes.txt"), "mine").unwrap();

    let result = library.applied();

    assert_eq!((result.moved, result.failed), (2, 0));
    assert_eq!(
        library.content("films/Alien (1999)/Alien (1999) 1080p.mkv"),
        Some("Alien".into())
    );
    assert!(!library.path("films/old").exists());
    assert!(library.path("films/kept/notes.txt").exists());
    assert_eq!(library.host.jobs(), [("library.scan", "organize")]);
}

#[test]
#[cfg(target_os = "linux")]
fn a_file_moves_to_a_folder_on_another_disk() {
    let library = kroma::testing::temp_dir("organize-here");
    let disk = PathBuf::from("/dev/shm").join(library.path().file_name().unwrap());
    let (from, to) = (library.path().join("a.mkv"), disk.join("Alien/a.mkv"));
    std::fs::write(&from, "Alien").unwrap();

    move_file(&from, &to).unwrap();

    assert_eq!(std::fs::read_to_string(&to).unwrap(), "Alien");
    assert!(!from.exists());
    std::fs::remove_dir_all(disk).unwrap();
}

#[test]
fn a_name_another_file_holds_is_refused_and_both_files_stay() {
    let library = Library::empty();
    library.film("Alien", "films/a.mkv");
    let taken = "films/Alien (1999)/Alien (1999) 1080p.mkv";
    std::fs::create_dir_all(library.path("films/Alien (1999)")).unwrap();
    std::fs::write(library.path(taken), "another cut").unwrap();

    let result = library.applied();

    assert_eq!((result.moved, result.failed), (0, 1));
    assert!(result.errors[0].starts_with("Alien: target already exists: "));
    assert_eq!(library.content(taken), Some("another cut".into()));
    assert_eq!(library.content("films/a.mkv"), Some("Alien".into()));
    assert!(library.host.jobs().is_empty());
}

#[test]
fn a_file_stays_in_the_folder_of_its_library_it_is_in() {
    let folders = HashMap::from([(
        "films".to_owned(),
        vec![PathBuf::from("/a"), PathBuf::from("/b")],
    )]);
    let root = |library: &str, file: &str| library_root(&folders, library, file.as_ref());

    assert_eq!(root("films", "/b/x.mkv"), Some("/b".into()));
    assert_eq!(root("films", "/elsewhere/x.mkv"), Some("/a".into()));
    assert_eq!(root("gone", "/a/x.mkv"), None);
}
