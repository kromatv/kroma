use super::*;

const NOTES: &str =
    "CREATE TABLE notes (id INTEGER PRIMARY KEY, rate REAL, name TEXT, art BLOB, none TEXT)";

struct World {
    _dir: kroma_testing::TempDir,
    scratch: PathBuf,
}

impl World {
    fn new() -> Self {
        let dir = kroma_testing::temp_dir("wasm-runner-sql");
        let scratch = dir.path().to_path_buf();
        Self { _dir: dir, scratch }
    }

    fn named(&self, file: &str) -> String {
        self.scratch.join(file).to_string_lossy().into_owned()
    }

    fn open(&self, file: &str) -> Result<Box<dyn SqlConnection>, SqlFailure> {
        ScratchDatabases::new(self.scratch.clone()).open(&self.named(file))
    }
}

fn a_row() -> Vec<SqlValue> {
    vec![
        SqlValue::Integer(7),
        SqlValue::Real(0.5),
        SqlValue::Text("Nosferatu".to_string()),
        SqlValue::Blob(vec![1, 2]),
        SqlValue::Null,
    ]
}

#[test]
fn a_row_comes_back_as_it_was_written_and_so_does_its_copy() {
    let world = World::new();
    let mut notes = world.open("notes.sqlite").unwrap();
    notes.batch(NOTES).unwrap();

    let written = notes
        .run("INSERT INTO notes VALUES (?1, ?2, ?3, ?4, ?5)", &a_row())
        .unwrap();
    notes.snapshot(&world.named("copy.sqlite")).unwrap();
    let read = world
        .open("copy.sqlite")
        .unwrap()
        .run("SELECT * FROM notes", &[])
        .unwrap();

    assert_eq!((written.changes, written.last_insert_rowid), (1, 7));
    assert_eq!(read.columns, ["id", "rate", "name", "art", "none"]);
    assert_eq!(format!("{:?}", read.rows), format!("{:?}", [a_row()]));
    assert_eq!(read.changes, 0);
}

#[test]
fn a_transaction_left_open_is_undone_when_its_connection_closes() {
    let world = World::new();
    let mut left = world.open("notes.sqlite").unwrap();
    left.batch(NOTES).unwrap();
    left.batch("BEGIN; INSERT INTO notes (id) VALUES (1)")
        .unwrap();

    drop(left);

    let mut next = world.open("notes.sqlite").unwrap();
    assert!(next
        .run("SELECT * FROM notes", &[])
        .unwrap()
        .rows
        .is_empty());
}

#[test]
fn a_statement_or_a_file_that_is_refused_says_so() {
    let world = World::new();
    std::fs::create_dir(world.scratch.join("folder")).unwrap();
    let mut notes = world.open("notes.sqlite").unwrap();

    let refusals = [
        notes.run("SELECT * FROM nowhere", &[]).unwrap_err(),
        notes.batch("DROP TABLE nowhere").unwrap_err(),
        world.open("../elsewhere.sqlite").err().unwrap(),
        world.open("folder").err().unwrap(),
    ];

    assert_eq!(
        refusals.each_ref().map(|refusal| refusal.code),
        [SQLITE_ERROR, SQLITE_ERROR, SQLITE_AUTH, SQLITE_ERROR]
    );
    assert_eq!(refusals[0].message, "no such table: nowhere");
    assert!(refusals[2]
        .message
        .ends_with("is outside the test's scratch dir"));
}
