use super::{Around, Beside, Rules, Tree, Walk};
use crate::code::{Reader, States, Writer};
use crate::levels::{LevelCoder, Shapes};
use crate::sets::{Head, Kind, OfFilm, OfPictures};
use crate::units::AFTER;

const ACROSS: usize = 4;
const TREES: usize = 400;
const COARSENESS: i32 = 30;

/// What trees are written by, told in every way there is.
struct Lab {
    film: OfFilm,
    pictures: OfPictures,
    head: Head,
    shapes: Shapes,
    offsets_left: [bool; 2],
}

impl Lab {
    fn new(smallest: u32, kind: Kind) -> Self {
        let film = OfFilm {
            size: [ACROSS, TREES / ACROSS].map(|count| (count << 6) as i32),
            depth: 10,
            blocks: [smallest, 6],
            transforms: [2, 5],
            splits: [2, 2],
            cuts_unevenly: true,
            has_offsets: true,
            ..OfFilm::default()
        };
        let pictures = OfPictures {
            skips_transforms: true,
            varies: Some(1),
            ..OfPictures::default()
        };
        let mut head = Head::default();
        head.kind = kind;
        head.offsets = [true; 2];
        head.drawn.counts = [5, 2];
        head.drawn.lenders = 5;
        Self {
            film,
            pictures,
            head,
            shapes: Shapes::new(),
            offsets_left: [false, true],
        }
    }

    fn go(&self, coder: &mut impl LevelCoder, trees: &mut [Tree]) {
        let mut beside = Beside::new(ACROSS << 6, 6);
        beside.begin(COARSENESS);
        let rules = Rules {
            film: &self.film,
            pictures: &self.pictures,
            head: &self.head,
            shapes: &self.shapes,
            offsets_left: self.offsets_left,
        };
        for (nth, tree) in trees.iter_mut().enumerate() {
            let at = [nth % ACROSS, nth / ACROSS];
            let around = Around {
                left: at[0] > 0,
                above: at[1] > 0,
                above_right: at[1] > 0 && at[0] + 1 < ACROSS,
                above_left: at[0] > 0 && at[1] > 0,
            };
            let mut walk = Walk {
                coder,
                beside: &mut beside,
                tree,
                rules,
            };
            walk.tree(at, around);
        }
    }

    /// The trees `bytes` say.
    fn read(&self, bytes: &[u8]) -> Vec<Tree> {
        let mut trees: Vec<Tree> = (0..TREES).map(|_| Tree::new()).collect();
        let mut reader = Reader::new(States::new(2, COARSENESS), bytes);
        self.go(&mut reader, &mut trees);
        trees
    }

    /// The bytes that say `trees`.
    fn written(&self, mut trees: Vec<Tree>) -> Vec<u8> {
        for tree in &mut trees {
            tree.rewind();
            tree.blocks
                .iter_mut()
                .for_each(|block| block.aim = block.coarseness);
        }
        let mut writer = Writer::new(States::new(2, COARSENESS));
        self.go(&mut writer, &mut trees);
        writer.end_if(true);
        writer.bytes.extend([0; AFTER]);
        writer.bytes
    }
}

/// As many bytes as any of the trees may take, whose first is not the greatest: no
/// slice begins so.
fn any_bytes(seed: u32) -> Vec<u8> {
    let next = |last: &u32| {
        let mixed = last ^ last << 13;
        let mixed = mixed ^ mixed >> 17;
        Some(mixed ^ mixed << 5)
    };
    let numbers = std::iter::successors(Some(seed), next);
    let bytes = numbers.skip(1).map(|number| (number >> 11) as u8);
    std::iter::once(1).chain(bytes).take(1 << 18).collect()
}

#[test]
fn whatever_bytes_say_of_trees_is_written_so_that_the_same_is_read() {
    for (seed, smallest) in [(1, 3), (2, 4), (3, 3), (4, 4)] {
        for kind in [Kind::Alone, Kind::One, Kind::Both] {
            let mut lab = Lab::new(smallest, kind);
            lab.head.offsets = [seed != 1, seed != 2];
            lab.head.drawn.foresees_second = seed == 3;

            let trees = lab.read(&any_bytes(seed));
            lab.offsets_left = [false, seed % 2 == 1];
            lab.head.offsets = lab.offsets_left;
            let once = lab.written(trees);
            let twice = lab.written(lab.read(&once));

            assert!(once.len() > 1000, "{} bytes", once.len());
            assert!(once == twice, "seed {seed}, {kind:?}");
        }
    }
}

#[test]
fn trees_whose_coarseness_is_told_once_are_said_in_one_way_only() {
    let mut lab = Lab::new(4, Kind::Both);
    lab.pictures.varies = None;
    lab.head.offsets = lab.offsets_left;
    let bytes = any_bytes(5);

    let again = lab.written(lab.read(&bytes));

    let told = again.len() - AFTER - 4;
    assert!(told > 1000);
    assert!(bytes[..told] == again[..told]);
}
