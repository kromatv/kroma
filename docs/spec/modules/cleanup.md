# Cleanup

Status: **SHIPPED**, except removing without asking, which is agreed and not built.

Removing films and episodes once people have watched them, so a disk does not fill up. KROMA
proposes, and an admin confirms. The library itself still never deletes (LIB-48): cleanup acts
on a rule an admin wrote, the way an upgrade replaces a file on an admin's choice (MOD-74).

**MOD-114** (SHIPPED) - Cleanup is a module. A server without it never removes a file because it
was watched.

## What a rule matches

Status: **SHIPPED**

**MOD-115** (SHIPPED) - Cleanup proposes nothing until an admin writes a rule. A rule covers one
library.

**MOD-116** (SHIPPED) - An admin can change a rule, pause it or delete it at any time.

**MOD-117** (SHIPPED) - A rule matches a film or an episode that at least one person has watched
(PLAY-37), even if they started it again since (PLAY-40), once nobody has played it or marked it
watched for a number of days, 30 by default.

**MOD-118** (SHIPPED) - A show is judged one episode at a time. A file that holds several
episodes (LIB-68) matches only when every one of them does.

## What is always kept

Status: **SHIPPED**

The people of one server do not watch at the same pace.

**MOD-119** (SHIPPED) - No rule matches what this section keeps.

**MOD-120** (SHIPPED) - A film is kept for each person who started it, past the resume threshold
(PLAY-61), and has not finished it. An episode is kept for each person who has started or
watched any episode of its show, and has not finished this one.

**MOD-121** (SHIPPED) - A person who has played nothing of the film or the show for 90 days stops
keeping it under MOD-120, so one abandoned show does not hold the disk forever.

**MOD-122** (SHIPPED) - A film or a show someone saved (BROWSE-32) is kept until that person has
watched it, however long that takes. A saved show keeps each episode they have not watched.

**MOD-123** (SHIPPED) - What an open request asked for is kept until the request is settled, the
episodes it has already received included.

**MOD-140** (SHIPPED) - A film or an episode that is being downloaded, a better version of it for
example, is kept until that download is over.

**MOD-124** (SHIPPED) - An admin can mark a film, a show, a season or an episode to keep, and it
is kept until the mark is taken off.

## The list an admin confirms

Status: **SHIPPED**

**MOD-125** (SHIPPED) - Everything the rules match is one list. For each film or episode it says
which rule matched, when it was last watched, and how much space removing it frees.

**MOD-126** (SHIPPED) - The space shown is what the disk gains once the file has left the recycle
bin (MOD-131). A file that shares its space with a download the client still holds counts as
nothing, and the list says so.

**MOD-127** (SHIPPED) - Nothing on the list is removed until an admin chooses what goes and
confirms it, unless its rule is automatic (MOD-137).

**MOD-128** (SHIPPED) - Whatever is about to go, confirmed or automatic, is judged once more at
that moment. What no longer matches, because someone started it since, stays, and the admin is
told what stayed.

## Removing and putting back

Status: **SHIPPED**

**MOD-129** (SHIPPED) - Removing a film or an episode stops monitoring it first (LIB-52, LIB-62).
No automatic search brings it back, until a person or a request monitors it again. The rest of
its show stays monitored as it was.

**MOD-130** (SHIPPED) - A film or an episode goes with every file of every edition of it
(MEDIA-2, MEDIA-3).

**MOD-131** (SHIPPED) - A removed file and its subtitle files go to the recycle bin, the one
replaced files go to, and leave it after the same number of days (MOD-79).

**MOD-132** (SHIPPED) - An admin can choose the bin with or without acquisition installed. With
no bin, or one that MOD-139 would refuse, cleanup shows its list, says why and removes nothing.

**MOD-139** (SHIPPED) - A folder inside a library's folder, or one that holds a library's
folder, is refused as the bin, because a scan would bring back what was removed. A bin chosen
that way before it was refused still takes the files an upgrade replaces.

**MOD-133** (SHIPPED) - What was removed is marked absent, like anything whose file is gone
(LIB-45). Its watch history, its ratings and the lists it is on are kept.

**MOD-134** (SHIPPED) - Until its file has left the bin, an admin can put a film or an episode
back, and the file returns to where it was. When the admin has chosen another bin since, or its
disk is away, the history names the folder that holds the file.

**MOD-135** (SHIPPED) - What is put back is monitored again if it was before, and is marked to
keep (MOD-124).

**MOD-136** (SHIPPED) - Each removal is recorded: what went, when, under which rule, how much
space it takes, and which admin confirmed it, or that it was automatic.

## Removing without asking

Status: **AGREED**

**MOD-137** (AGREED) - A rule can be automatic: it removes what it matches without an admin
confirming. This is off for every rule until an admin turns it on for that one.

**MOD-138** (AGREED) - When the automatic rules together would remove more than 20 films and
episodes at once, none of them is removed. They stay on the list, and the admin is told they
wait there.

## Not in scope

Status: **AGREED**

- **Removing what nobody watched**, because it is old or large, is not promised.
- **Removing the download from its client**, which frees the space a shared file still takes, is
  not decided.
- **Telling people that something is about to go**, such as a row of the home, is not decided.
- **Deleting a title's history** stays a person's own act (LIB-49).
