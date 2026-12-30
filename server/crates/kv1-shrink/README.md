# KV1 shrink

The picture of an H.265 film made to less than half of its bytes without being
decoded. A decoder and an encoder take a small server about as long as the film
lasts. This takes minutes, on a processor of any kind, and starts no program.

| | |
| --- | --- |
| Read here | H.265, Main and Main 10, 4:2:0 |
| Made here | the same, with about 40 % of its bytes where the film was coded with care |
| Left as it was | its size, its blocks, vectors and modes, the order of its pictures, HDR |

## How it works

A film spends most of its bytes on levels: numbers that say, block by block, what
is left once a picture was drawn from others. They are read, made coarser, and
written again with the rest as it was. Nothing is searched for, which is what an
encoder spends its time on.

A level that changes makes a picture a little different from the one the film had,
and so are all those drawn from it. That difference is the drift. It is followed
from picture to picture at half the size, through the same vectors, and wherever a
block has levels of its own they take it back. A key picture is drawn from nothing
but itself, so there it is worked out to the last bit, at full size: what every
other picture leans on does not drift. A new scene may begin without one. Where a
picture drawn from others has mostly blocks of its own, the drift of those is followed
at full size too.

The smaller pictures say of themselves how coarse they are by a set of their own,
which is added to those the file holds. Smaller pictures and those of the film as
they were can then follow each other in one file, from any key picture on.

## How to use it

A [`Shrinker`] is made from what a file says of its H.265 track. It is given the
pictures from one a player can begin with up to the next, and answers as many. A
[`Room`] is the memory it works in, kept from one run to the next. Each thread has
its own, and they all share one shrinker.

```rust
use kv1_shrink::{Room, Shrinker};

fn smaller(record: &[u8], runs: &[Vec<&[u8]>]) -> Option<(Vec<u8>, Vec<Vec<u8>>)> {
    let shrinker = Shrinker::new(record)?;
    let mut room = Room::default();
    let mut pictures = Vec::new();
    for run in runs {
        match shrinker.shrink(&mut room, run) {
            Some(smaller) => pictures.extend(smaller),
            None => pictures.extend(run.iter().map(|picture| picture.to_vec())),
        }
    }
    Some((shrinker.record().to_vec(), pictures))
}

assert!(smaller(&[], &[]).is_none());
```

`None` means that the film is coded in a way that is not known here, or that a run
is damaged. It is then left as it is: a player reads both.

## What it leaves alone

These are refused, by the record or by the run they are in: 4:2:2, 4:4:4 and
pictures without colors, scaling lists, tiles, samples told as they are, blocks
told without loss, slices that lean on the one before, constrained intra
prediction, pictures kept for long, and a picture that weighs another more than
four times. Few films have any of them.

## What it does not get right

- A large even block drawn from its own picture may be drawn as a slope, which a
  decoder decides from the samples round it. In a picture drawn from others that is
  not followed: about one in 25 of these blocks is then a little too bright or too
  dark until the next key picture.
- Where a picture drawn from others has some blocks of its own among blocks that move,
  the drift is known at half the size only. In a film with strong noise those blocks
  can then be too bright or too dark until the next key picture.
- The pictures shown before the key picture a run begins with lean on the run
  before it, which is not looked at. They count as if it had not drifted.

On films of 1080p this comes to about 97 of 100 on a phone's screen and 86 on a
television's, by VMAF.

## What it is held against

Films made by x265 in every way it codes them, in `tests/`: each is seen through a
decoder before and after, picture by picture. Both ways of adding eight numbers at
once, that of x86-64 and the one for everything else, are held against each other.
Of the 188 streams the JCT-VC publishes to test decoders, 106 are refused. All but
four of the others come out as they were meant to, and those four are made of the
blocks of the second point above.
