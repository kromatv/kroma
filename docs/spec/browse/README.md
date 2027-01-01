# Browse

Status: **SHIPPED**, with the deferrals named at the end. Sections carry their own status
below.

What a person sees when they open KROMA with nothing in mind, and how they find the title
they do have in mind. The home answers the first, search the second. Both stop where
[`playback/`](../playback/) begins: this file decides what is offered, never what happens
once it is chosen. Who may see a title at all is [`accounts/`](../accounts/).

The short clip a title plays when a viewer stops on it has its own chapter,
[`preview-clips.md`](preview-clips.md).

## The home is made for one viewer

Status: **SHIPPED**

**BROWSE-1** (SHIPPED) - The home is built for the account looking at it. Two people of one
household opening it on the same day do not get the same page.

**BROWSE-2** (SHIPPED) - A viewer with no history still opens on a full page: with nothing to
read a taste from, titles are ordered by what recommends them to anybody (their rating, how
recently they arrived, what the household is watching).

**BROWSE-3** (SHIPPED) - The home is the same on every surface: the same sections, in the same
order, for the same viewer. A surface decides how a section is drawn, never which sections
there are.

**BROWSE-4** (SHIPPED) - The order of a row sways from one day to the next and holds still
within a day, so the page is not the same every morning and does not shuffle between two
visits an hour apart.

**BROWSE-83** (SHIPPED) - What follows the time follows the viewer's own clock, wherever the
server is: the evening and weekend rows, the season, and the midnight at which a day's picks
turn. A client that does not tell its clock is given the last one that account told.

## How a section asks to be drawn

Status: **SHIPPED**

**BROWSE-5** (SHIPPED) - Every section names one layout, and the shape says what the section
is. A **rail** is a row of posters, and a **wide** rail a row of landscape cards with room for a
line under each title. A **ranked** rail is numbered because its order is the point. A
**spotlight** gives one title the width of the page, a **collection** gives it to several titles
under one name with a line on what they share, and the **hero** is the few titles the page opens
on, shown one at a time. Four more each belong to one kind of section: **episodes** (shows that
gained episodes, each with which one came and when, in words), **because** (what a title the
viewer watched leads to), **person** (somebody's titles, the earliest first) and **ends** (each
title with the time it would end). Five suit any titles (see BROWSE-165): **stage** (one poster
at a time, with why it was picked), **mosaic** (pictures of one size on two rows), **dense**
(small posters on two rows), **lines** (each title's name in large type, its own line under it)
and **shelf** (one title open with what it is and the next ones beside it).

**BROWSE-6** (SHIPPED) - A client is only sent the layouts it says it can draw. A layout it
cannot draw arrives as a rail when the section still reads as one, new episodes as a wide rail
where the client draws those, and is left out when it does not: a hero is not a row of five
posters.

**BROWSE-7** (SHIPPED) - An app released before a layout existed therefore keeps a home it can
draw, and still gains every new row that is a rail.

**BROWSE-8** (SHIPPED) - A section may say one line about an entry: why it is offered to this
viewer ("for you, from this director", "on your list", "new") or what is new in it ("3 new
episodes"). A client shows the line where its layout has room for one.

**BROWSE-89** (SHIPPED) - A section says what it starts from, where that is part of its shape:
the title the viewer watched, or the person it is about with how many of their titles the library
holds and how many the viewer has seen. A section that starts from a title the viewer may not see
is left out.

**BROWSE-135** (SHIPPED) - The shapes of one kind of section, and the opening below, are a beta an
owner turns on for the accounts they choose. An account without it keeps the rails, and the top
ten looks the same with it and without it.

**BROWSE-136** (SHIPPED) - With the beta, the home opens on the hero's titles as a slideshow of
full pictures that turn by themselves. It holds still under a finger, a pointer or the keyboard,
while another page is over it, after a press on its pause button, and for a viewer who asked for
less motion. On a television it turns only while the focus is on its buttons, and stays where the
remote put it.

**BROWSE-162** (SHIPPED) - On a phone, the clock, the logo, the buttons and the filter over that
slideshow read on any picture, a pure white one included. So do the clock and the Back button over
the picture of a film, a series or a genre. The words over the slideshow read too, on a small phone
as on a large one, in the light theme as in the dark one.

**BROWSE-137** (SHIPPED) - With the beta, what the viewer left part way comes first: the last
title large, with the time it would end, and the others as lines with what is left of each.

**BROWSE-138** (SHIPPED) - Where the text of the device is large enough that it would not stand on
a picture, a section keeps its heading over a plain rail.

## What a page holds

Status: **SHIPPED**

**BROWSE-9** (SHIPPED) - The hero holds at most five titles and takes a small share of a small
library, so that a library of thirty titles is not spent on its first screen.

**BROWSE-10** (SHIPPED) - No recommendation repeats a title another recommendation on the same
page already offers. The hero and the spotlight choose first, because they show a title large.

**BROWSE-68** (SHIPPED) - A page draws each shape once, rails, wide rails and shelves aside. A
shape that says what its section is goes to the first section that asks for it. So a page
features at most one collection: the season's theme while it is in season, and otherwise a
collection put together for everyone (a director's films, a saga) that says why.

**BROWSE-165** (SHIPPED) - The home does not look the same every day. The viewer's list is always
a shelf. The other sections whose shape says nothing of what they are go round the five shapes
that suit any titles, one further with each day's home and not in the same order for every
viewer. The first of them always has one, the others are a rail one day in three, and up to two
are a shelf as well.

**BROWSE-166** (SHIPPED) - A section keeps its shape until the home of the next day. Opening the
home again changes nothing, and neither does a section that comes or goes because the viewer
watched something.

**BROWSE-167** (SHIPPED) - A section gets only a shape its titles can fill: a picture for each
where the shape draws pictures, a line for each where it quotes one, eight titles for two rows of
posters, and room for the line that says why the section or its titles are there. Two tall shapes
never stand one under the other.

**BROWSE-11** (SHIPPED) - A row that lists facts (what was added, what gained episodes, what
is trending, what the viewer saved or loved) shows what it lists, whatever the other rows hold.

**BROWSE-12** (SHIPPED) - A title the library holds under two entries is recommended once.

**BROWSE-13** (SHIPPED) - A title the viewer finished, dropped, or has in progress is not
recommended. It still appears in the rows that list facts.

**BROWSE-14** (SHIPPED) - A row with too few titles to look like a row is not shown. A row is
never padded with titles that do not belong in it.

**BROWSE-15** (SHIPPED) - A row that makes a claim about its members ("with this actor", "like
that film") is promised its minimum before the general rows take their pick, so a small
library keeps its specific rows.

## Reading a taste

Status: **SHIPPED**

**BROWSE-16** (SHIPPED) - A taste is read from what the viewer did, never asked for. Finishing
a title counts for it, and going back to it counts for more. A season watched says more than
an episode. Saving a title counts for it.

**BROWSE-17** (SHIPPED) - A film left in its first minutes and not returned to counts against
what it is, as does a show sampled for one episode and abandoned. One that was only just
started counts neither way.

**BROWSE-52** (SHIPPED) - A viewer can say they are not interested in a title from its menu on
every surface, and see the titles they said it of on their account, each one with a way to take
it back.

**BROWSE-73** (SHIPPED) - A title the viewer said they are not interested in is not recommended
to them again, whatever else they did with it. It still appears in the rows that list facts.
Taking it back makes it a candidate again.

**BROWSE-74** (SHIPPED) - Saying so counts against what the title is twice as much as dropping a
film in its first minutes, and fades with time the same way.

**BROWSE-75** (SHIPPED) - A viewer can rate a title from its page on every surface, and from its
poster on the web, with one control that offers three answers: not for me, I like it, I love it.
A new answer replaces the last, and choosing the same one again takes it back. Not for me is the
same answer as not interested.

**BROWSE-76** (SHIPPED) - A title the viewer likes counts for what it is as much as one they
finished, and one they love as much as one they went back to, whatever they did with it.
Either way it is not recommended to them again, like a title they watched.

**BROWSE-18** (SHIPPED) - A taste fades with time without vanishing: last week says more than
last year, and last year still says something.

**BROWSE-19** (SHIPPED) - A title is described by its genres, the people in it and behind it,
its decade and whether it is a film or a show. A rare trait says more than a common one:
sharing a director means more than sharing "drama".

**BROWSE-20** (SHIPPED) - One title is not a leaning. A genre or a person earns a row of its
own once the viewer liked at least two titles that carry it.

**BROWSE-21** (SHIPPED) - Recommendations need no module. A module that embeds titles sharpens
the order when it is installed and is not missed when it is not.

**BROWSE-80** (SHIPPED) - How much each of these counts is learnt from what the viewers of the
server went on to finish, every night: for the household first, then for each viewer. So are
the hour they watch at, the season, what they asked for, and a title offered for days and left
there. What was learnt orders the home only while it would have placed the titles they finished
higher than the server's own weights do, for certain and not by chance.

**BROWSE-81** (SHIPPED) - Nothing learnt leaves the server, and learning needs no module and no
language model.

**BROWSE-82** (SHIPPED) - "For you" on a phone's search screen offers films in the order the
viewer's home ranks them, to somebody who has watched nothing yet too.

**BROWSE-84** (SHIPPED) - Under the hero, the new episodes and "For you", the rows of a home
stand in the order that would have put the row holding what the viewer finished next the
highest, learnt every night from the homes they would have found, for the household first and
then for each viewer. It is followed only while it does better than the order written by hand,
for certain and not by chance. No row disappears for it, two rows of one kind never follow each
other while another is left, and the order sways a little from one day to the next. The rows of
the Films and Series pages follow it too, after the one the page's order gives a sense to. An
order an admin chose for the home comes before it (BROWSE-157).

**BROWSE-53** (SHIPPED) - The first home, Films page and Series page of each day are noted for
each viewer, as the rows they held and the titles at their head, on the server alone and for 120
days. A title offered for days and left there makes way for others once the server learnt that
its viewers are like that, and an admin can see what each kind of row led to.

## Rows that make a claim

Status: **SHIPPED**

**BROWSE-22** (SHIPPED) - "Because you watched X" holds only titles that share a genre with X
and resemble it. It is offered for the latest titles the viewer clearly liked.

**BROWSE-23** (SHIPPED) - A genre row holds only titles of that genre, and a person's row only
titles that credit them.

**BROWSE-24** (SHIPPED) - A themed row is a rule before it is a ranking. A title is a member
only when its genres allow it and none of them is one the theme excludes, and, where the theme
names something a genre cannot (Christmas, a heist, a true story), when its own title or
synopsis says so, in whatever language either was stored. A word that means something else in
another of those languages does not say so: a "planeta natal" is no Christmas. A row that says
it holds films holds no series.

**BROWSE-25** (SHIPPED) - A slasher set at Christmas is therefore not in the Christmas row, and
neither is a family film that never mentions Christmas.

**BROWSE-26** (SHIPPED) - An embedding may order the members of a theme. It never admits one.

**BROWSE-27** (SHIPPED) - A theme that is only a mood, which no rule can check, is shown only
while a module that embeds titles answers, and only over the titles that clear that module's
own threshold.

**BROWSE-28** (SHIPPED) - Themes follow the calendar and the clock: a season's themes in its
months, evening themes in the evening, family themes at the weekend. Seasonal themes come
first.

## Beside a title

Status: **SHIPPED**

**BROWSE-77** (SHIPPED) - A film's page offers the films to watch beside it. The other parts of
its saga come first, the one after it leading, then the films made of the same things: their
themes above all, then their genres, the people in them and behind them, their studios, and
whether they are drawn and as well known. What the metadata provider lists next to it counts
too, and how they read when a module embeds titles.

**BROWSE-78** (SHIPPED) - What the viewer has already watched or started comes after what they
have not, a saga apart, and a title they turned down is never offered. The first film offered,
the one the end of a film proposes, is one they have not seen while the library holds one.

**BROWSE-79** (SHIPPED) - A film the library holds twice is offered once, and never beside
itself.

**BROWSE-85** (SHIPPED) - When the server has an AI model, a title's page also offers what the
model picks for a fan of it, with one line on what ties them together. The model picks only
among the library's films and series nearest to that title, less the few the row above opens
with. A library too small to pick from shows no such row.

## Rows that list facts

Status: **SHIPPED**

**BROWSE-29** (SHIPPED) - New films and new shows are two rows. A show is new by when its
first episode arrived.

**BROWSE-30** (SHIPPED) - "New episodes" lists the shows that were already in the library and
gained episodes in the last three weeks, the ones the viewer follows first. Each says what is
new in it: the episode, or how many.

**BROWSE-31** (SHIPPED) - "Trending" is a ranked row of at most ten. A household of several
leads it with what it watched most over the last month.

**BROWSE-55** (SHIPPED) - What the world is watching this week, as the metadata provider ranks
it, fills the rest of the trending row, restricted to titles the library holds. A household
of one is given that ranking alone: its own plays are its history, not a trend.

**BROWSE-56** (SHIPPED) - The provider's ranking never delays the home. It is read in the
background, kept for half a day, and a server that cannot reach the provider simply shows
what the household watched.

**BROWSE-32** (SHIPPED) - What the viewer saved and has not finished is a row of the home, the
latest save first.

**BROWSE-33** (SHIPPED) - An admin can hide the recently added rows, like every other kind of row
(BROWSE-155). A server whose owner had turned them off before then keeps them hidden.

**BROWSE-61** (SHIPPED) - While a scan runs, the home gains each title as the scan matches it,
without a reload. A new owner watches the library arrive ([`admin/setup.md`](../admin/setup.md)).

## The rows an admin arranges

Status: **SHIPPED**

**BROWSE-155** (SHIPPED) - An admin can hide each kind of row the home has under its hero, and
choose the order they stand in. It is one arrangement for the whole server: every account sees
it, on every app. The hero always comes first, and Continue watching under it.

**BROWSE-156** (SHIPPED) - Until an admin arranges it, the home holds the rows it always did, in
the order the server learns (BROWSE-84). Hiding a kind of row leaves the others in that order.

**BROWSE-157** (SHIPPED) - An order the admin chose stands for everyone, whatever the server
learns, until the admin gives the order back to it. A kind that has several rows keeps them
together, and a kind the admin did not place comes after the ones they did.

**BROWSE-158** (SHIPPED) - An app released before the home could be arranged follows the
arrangement too. No app draws a row of its own where the admin hid one.

## Search

Status: **SHIPPED**

**BROWSE-34** (SHIPPED) - Every word of a query has to land somewhere in a result: its title in
any stored language, the people in it or behind it, its genres, its synopsis. A title outranks
a name, a name a genre, a genre a synopsis.

**BROWSE-35** (SHIPPED) - The last word may be unfinished, and a typo is forgiven in a title or
a name. It is not forgiven in a synopsis, where at any useful distance most queries match by
accident.

**BROWSE-36** (SHIPPED) - A query that is the whole title comes before the titles that only
start with it, and those before the titles that merely contain it.

**BROWSE-37** (SHIPPED) - A year beside a title is read as the release year and picks the film
of that year among namesakes. A year that is part of a title still finds that title.

**BROWSE-38** (SHIPPED) - An episode can be named by its number, however it is written
("s02e05", "2x05", "season 2 episode 5"). It then comes before the show it belongs to.

**BROWSE-39** (SHIPPED) - A sequel is found however its number is written: "2", "II" and "two"
are one number.

**BROWSE-40** (SHIPPED) - A title written with a hyphen is found typed as one word, and the
reverse.

**BROWSE-41** (SHIPPED) - A word naming a kind ("film", "series") beside a title favours that
kind. Alone, it is a word like any other.

**BROWSE-42** (SHIPPED) - A full name ranks the titles of that person above a title that merely
holds both words in two different credits.

**BROWSE-43** (SHIPPED) - A query nothing answers in full is read again more loosely, in this
order: word for word; as one word; for most of its words; and, when a module embeds titles,
for its meaning.

**BROWSE-44** (SHIPPED) - A query that matches a credited person's name answers with the
person as well as with their titles.

**BROWSE-45** (SHIPPED) - Search obeys visibility ([`accounts/`](../accounts/)): a title in a
library the asker cannot see takes no place in the results, and a person is counted only over
the titles the asker may see.

**BROWSE-62** (SHIPPED) - The home, search and a person's page obey the viewer's maturity
ceiling and the titles an admin blocked or allowed for them
([`accounts/kids.md`](../accounts/kids.md)) as they obey visibility: a title kept from the
viewer takes no place, and a person is counted only over the titles left.

**BROWSE-46** (SHIPPED) - A title the asker is in the middle of, or saved, comes before its
namesake.

**BROWSE-47** (SHIPPED) - A show that matches is listed once, without its episodes. A show
that did not match itself is represented by at most three of its episodes.

**BROWSE-48** (SHIPPED) - A title the library holds under two entries is listed once, in
search and on a person's page.

**BROWSE-67** (SHIPPED) - A viewer who may request titles searches TMDB as well as the
library, and the answers come in two parts: the titles the library holds, then the ones it
could request. A title the library holds is never offered for request. On the web the viewer
can narrow the answers to either part, and each choice says how many titles it holds.

**BROWSE-164** (SHIPPED) - Before a word is typed, a television's search screen offers what is
picked for the viewer, or the first row of their home where nothing is picked yet, and the
library's most common genres. Both stay until the first answer comes.

## Filtering the Films and Series pages

Status: **SHIPPED** on web, television and mobile

**BROWSE-64** (SHIPPED) - The Films and Series pages filter by audio language and by subtitle
language, beside the genre. Each lists only the languages the titles on the page carry, with
how many titles carry each. A title passes when any track of any of its files is in that
language, default or not, and with both set it must pass both. The web, television and mobile
clients do this. On television and on mobile each filter is a chip in the row of sorts and
genres, and opens the list of languages.

**BROWSE-65** (SHIPPED) - A subtitle file beside a video, and a subtitle downloaded for it,
count for the subtitle filter. A file put beside a video counts once the next library scan has
read its folder.

**BROWSE-66** (SHIPPED) - With both filters set, a series passes only when one of its episodes
has both, not when one episode has the audio and another the subtitles.

**BROWSE-150** (SHIPPED) - The Films and Series pages can be narrowed to one library, ahead of
every other filter. The filter lists the libraries the titles on the page come from, under the
names an admin gave them, with how many titles each holds. A viewer sees only the libraries
they were granted. The page opens on every library.

**BROWSE-151** (SHIPPED) - The library filter is there only when the titles on the page come from
two libraries or more. A server with one library of films and one of series shows none.

**BROWSE-159** (SHIPPED) - Once a library is picked, the page offers the genres and the languages
of that library, counted in it. Picking another keeps the order and starts with no genre and no
language. The library is named above the title of the page while no genre is.

## Picking a genre

Status: **SHIPPED** on web, television and mobile

**BROWSE-86** (SHIPPED) - The Films and Series pages offer every genre their titles carry in one
list, in the alphabetical order of the viewer's language. Each genre shows its own colour, a
picture of one of its titles and how many titles carry it.

**BROWSE-87** (SHIPPED) - The list marks the genre that is set, and its first choice goes back to
every title.

**BROWSE-88** (SHIPPED) - On the web and on mobile, the page of a genre opens the same list, and
a pick there changes the genre without leaving the page.

## Sections across the Films and Series grids

Status: **SHIPPED** on web

**BROWSE-69** (SHIPPED) - The Films page and the Series page lay sections across their grid,
always between two whole rows, so no title moves, hides or leaves the order the page is sorted
in. The first comes after the second row, then one every eight rows while four rows are left
under it, eight at most. A grid too short for that has one, under it. In title order there is
only the first, so a letter of the rail still lands on its row.

**BROWSE-70** (SHIPPED) - A section is a title of that kind picked for the viewer, a collection
of that kind, or a row of that kind: what resembles a title they liked, an actor or a director
they come back to, what has waited in the library for months unwatched, a decade, a genre they
lean to, the acclaimed. Two sections of one shape never follow each other while another is
left. The page's order leads the rows: decades in release order, the acclaimed in rating order,
what has waited longest otherwise.

**BROWSE-71** (SHIPPED) - A section shows only titles the grid holds as filtered, none another
section of the page shows, and none from the rows around it unless the grid is too short to
spare them. One left with too few titles is not laid; its place stays plain grid.

**BROWSE-72** (SHIPPED) - What the sections pick turns once a day, at the viewer's midnight, and
holds through the day, so coming back to the page finds them where they were. A title day and a
collection day take turns leading the page.

## Every language

Status: **SHIPPED**

**BROWSE-57** (SHIPPED) - Nothing the home or the search recognises in text depends on one
language. The words for a film, a show, a season, an episode, the articles, the number words,
and the words a theme is known by (Christmas, a heist) are part of each language's copy, and
are read across every language the app ships: a query is understood whatever language it is
typed in, and a synopsis counts whichever language it was stored in.

**BROWSE-58** (SHIPPED) - Adding a language is adding its copy. Its words join the vocabulary
and its row titles, notes and plural forms are used, with no other change.

**BROWSE-59** (SHIPPED) - A synopsis shown on the home is cut by sentence, never by the box:
as many whole sentences as fit, and always the first one in full. It ends on a full stop, not
on an ellipsis. Where the device knows the sentence rules of the language it uses them.

**BROWSE-60** (SHIPPED) - A rank is drawn as a shape in the display face, the same on a
television, a phone and a browser. A ranking stops at nine, so every rank is one digit and
all of them are drawn the same size.

## The page of a film and of a series, as a beta

Status: **SHIPPED**, behind a switch an owner turns on

**BROWSE-139** (SHIPPED) - The new pages of a film and of a series are a beta an owner turns on for
the accounts they choose. An account without it keeps the pages it knows.

**BROWSE-140** (SHIPPED) - With the beta, a film's page tells its story first, then who plays in it,
what else its director directed in the library, the picture, the sound and the languages of its file
in words, and what is like it. A part with nothing to say is left out.

**BROWSE-152** (SHIPPED) - With the beta, what is like a film or a series is a slideshow: one title
at a time across the page, its name and its facts moving faster than its picture. The viewer turns
it, from a small picture or a mark for each title. It never turns by itself.

**BROWSE-141** (SHIPPED) - With the beta, a series shows the episode the viewer goes on with, named
by its season and its number in words, then its episodes, then who plays in it, then what is like it.

**BROWSE-142** (SHIPPED) - With the beta, the episodes of every season are one list: the next season
follows the last episode of the one before as the viewer scrolls. The posters of the seasons, or
their names beside the list on a television, lead to each one. On a phone and on the web, a season
says how many of its episodes the server holds, and carries the one button that asks for the others,
and a button leads past the list of a series of several seasons, to who plays in it.

## Moving between pages on a television, as a beta

Status: **SHIPPED** on the television, behind a switch an owner turns on

**BROWSE-143** (SHIPPED) - The movement between the television's pages and the title a held OK opens
are a beta an owner turns on for the accounts they choose. An account without it keeps the panel
and the pages it knows.

**BROWSE-144** (SHIPPED) - With the beta, OK on a title grows its picture until it is the picture of
its page, and Back shrinks it to the tile it came from. A viewer who asked for less motion sees the
page at once.

**BROWSE-145** (SHIPPED) - With the beta, a held OK opens the title over the whole screen, with its
picture, what it is about and what can be done with it. Back closes it, and the focus is on the tile
again.

**BROWSE-146** (SHIPPED) - With the beta, Back from far down a section of the top bar first goes to
its top, with the focus on the bar, and leaves it only from there.

## A person's page

Status: **SHIPPED** on web, **AGREED** elsewhere

**BROWSE-49** (SHIPPED) - A person's page lists the titles of the library that credit them,
best known first.

**BROWSE-50** (AGREED) - Under them it lists the rest of the person's filmography, the titles
the library does not hold, each leading to where it can be requested. The web client does
this; the television and mobile clients list the library titles only.

**BROWSE-63** (SHIPPED) - Under a maturity ceiling, a person's page lists only the titles the
library holds. The server knows no rating for the rest, so they count as unrated.

**BROWSE-51** (SHIPPED) - A guest spot as oneself on a talk show is not part of a filmography.

## Deliberately not done

Status: **DESIGN, NOT IMPLEMENTED**

**BROWSE-54** (DESIGN, NOT IMPLEMENTED) - Themes read from the provider's keywords. The
provider tags a title "christmas" or "heist" more reliably than its synopsis says so, and the
tags are fetched at enrichment but not kept. What shipped reads titles and synopses, which
needs no library to be enriched again.
