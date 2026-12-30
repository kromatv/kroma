# KV1 shrink

The picture of an H.264 or H.265 film made to about half of its bytes without an
encoder.
An encoder searches for the best way to draw each block, and a small server takes
about as long for that as the film lasts. Here the film's own choices are kept, so
this takes minutes, on a processor of any kind, and starts no program.

| | |
| --- | --- |
| Read here | H.265, Main and Main 10, and H.264 up to High of eight bits, 4:2:0 |
| Made here | the same, with 12 to 52 % of the bytes of an H.265 film and 38 to 64 % of those of an H.264 one, the fewest where the film has the most |
| Left as it was | its size, its blocks, vectors and modes, the order of its pictures, HDR |

## How it works

A film spends most of its bytes on levels: numbers that say, block by block, what
is left once a picture was drawn from others. They are read, made coarser, and
written again with the rest as it was. Nothing is searched for, which is what an
encoder spends its time on.

A level that changes makes a picture a little different from the one the film had,
and so are all those drawn from it. What is lost in one would be handed on to the
next, and grow. So each picture that others are drawn from is drawn twice, to the
last bit: as the film has it, and as it becomes. The levels of a block are then
those of what the film had there, less what it is drawn from now. Whatever was lost
before is made up for wherever a block has levels.

Half of the pictures of a film or more have none drawn from them. What is lost there
goes no further than the picture, so they are not drawn: their levels are made
coarser as they are. Where a block is drawn from the samples beside it, what is lost
would grow from one block to the next, so it is drawn, and so are those beside it.

Between the two are the pictures that others are drawn from, and that are themselves
drawn from one shown after them. They hand little on. They are drawn, but only their
blocks drawn from the samples beside them make up for what was lost before. The levels
of the others are made coarser as they are.

How much coarser the levels become depends on how fine they are, run by run. Those of most
films become ten steps coarser, where each six double the distance from one level to the
next, and those of a film with levels to spare up to eighteen: all then look about as good on
a phone. The levels of a picture less wide than a phone stay a little finer, since it is shown
enlarged.

How much work goes into that is an [`Effort`]. With less of it only the luma becomes coarser. The
levels of the chroma stay those of the film, which says by how much they are finer than
those of the luma, and nothing has to be drawn for them. With more of it the chroma of an
H.265 film becomes coarser too, a little less than the luma, since a loss is seen there
first, and only then does either go further than ten steps. That is a quarter more work. It
saves another 3 to 5 of 100 bytes of most films, 10 to 23 of a film coded finely, and 17 of
one with grain in its colors. The colors of an H.264 film always stay as they
are.

The smaller pictures say of themselves how coarse they are by a set of their own,
which is added to those the file holds. Smaller pictures and those of the film as
they were can then follow each other in one file, from any key picture on.

## How to use it

A [`Shrinker`] is made from what a file says of its H.264 or H.265 track, by
`of_h264` or `of_h265`. It is given the pictures from one a player can begin with up
to the next, and answers as many. A [`Room`] is the memory it works in, kept from one
run to the next. Each thread has its own, and they all share one shrinker.

```rust
use kv1_shrink::{Effort, Room, Shrinker};

fn smaller(record: &[u8], runs: &[Vec<&[u8]>]) -> Option<(Vec<u8>, Vec<Vec<u8>>)> {
    let shrinker = Shrinker::of_h265(record)?;
    let mut room = Room::default();
    let mut pictures = Vec::new();
    for run in runs {
        match shrinker.shrink((&mut room, Effort::More), run) {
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
prediction, pictures kept for long, slices of one picture that are smoothed in
different ways or drawn from different pictures, and a chroma so much finer than the
luma that the two cannot be told further apart. Few films have any of them.

Of H.264, these are refused too: levels written without arithmetic coding, pictures
made of two halves, as interlaced ones are, more than eight bits, slices told out of
order or twice, and a film whose pictures change size on the way.

The pictures shown before the key picture a run begins with lean on the run before
it, which is not looked at. They stay as they are.

## What it is held against

- Films made by x264 and x265 in every way they code them, in `tests/`: each is seen
  through a decoder before and after, picture by picture.
- In H.265, the samples of moved parts, the edges between blocks, what is added to a
  tree and what is round a block: each against a second version, written for the test
  from the text of the standard and as slow as that is.
- Both ways of adding eight numbers at once, that of x86-64 and the one for
  everything else, against each other.

By hand, both drawings of 1,100 small films of every kind were compared with those of
a decoder, and so were those of the 72 streams made smaller here out of the 188 the
JCT-VC publishes to test decoders: every sample was the same. At the same size its
pictures are 0.6 to 0.9 dB behind those x265 makes from the film, with the colors as they
are. The same was done
for 58 small films in H.264 and 19 streams of the JVT; there the pictures are 1.8 to
2 dB behind those of x264.
