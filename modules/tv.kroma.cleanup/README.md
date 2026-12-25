# Cleanup

Lists the films and episodes everyone has finished, and removes the ones an
admin confirms. A rule per library says how many days a title stays after
anyone last watched it. What the rules match, what is always kept and what
happens to a removed file is [the spec](../../docs/spec/modules/cleanup.md).

Nothing goes without a confirmation, and nothing is deleted at once: the files
wait in the recycle bin the server's settings name, the one the files an upgrade
replaced go to, and can be put back until they leave it.

## How a title goes

`POST /removals` writes a row per title in `removals` and queues the `remove`
job, so a restart in the middle picks up where it was. For each title the job:

1. asks the rules again, and leaves alone what no longer matches;
2. stops monitoring it, and keeps what it was in the row;
3. moves every file of every edition, and the subtitles beside them, to the bin;
4. asks the server to scan, which marks the title absent.

A move that fails puts back what had already moved. `POST /removals/{id}/back`
goes the other way: the files, then the monitoring, then a mark to keep, or the
rule would list the title again the same day.

## What a removal frees

A file imported from a download is often the same file on the disk under two
names, a hard link. Removing one of them frees nothing while the other is there,
so the list counts such a file as zero and says how much the download holds.

## Its data

- `rules`: the days of a library, and whether the rule is paused
- `keeps`: the films, shows, seasons and episodes an admin marked
- `removals`, `removed_files`: what was asked, how it ended, and where each file was

It reads the core's titles, files, watch history, lists, requests and downloads,
and writes two tables of it, `monitored` and `wanted`.
