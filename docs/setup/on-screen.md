# See who is on screen and which song is playing

For the owner of a server. At the end, the player shows the actors of the scene
you are watching and the song you are hearing, on every device. It is free, and
nothing about your films leaves your server.

This is a beta feature, so it is off until you turn it on.

## Before you begin

- KROMA 0.1.42 or later on the server and in the apps.
- 300 MB free in the data folder, for the list of film music.
- Films and series that KROMA matched with TMDB. A title without a match has no
  cast and no soundtrack to compare with.

## Turn it on

1. In the web app, open **Server** > **Features**.
2. Under **Beta**, turn on **On screen** and choose who has it.

KROMA downloads the list of film music, then listens to each title once. It works
in the background and pauses while somebody is watching, so a large library takes
several nights.

## Add the actors

KROMA recognizes the actors with a module, because reading faces takes more of the
processor than listening.

1. Open **Server** > **Modules** and find **Faces**.
2. Press **Install**.

The module downloads what it needs once, about 40 MB, then the **Cast on screen**
task reads your titles. Without the module, the player names the songs only.

## Check that it works

1. Open **Server** > **Tasks** and run **Song recognition**.
2. When it has read a film, play that film and pause it.

A line under the title says who is in the scene and which song is playing. Press it
for the whole list. Choose a person to see every scene they are in, or a scene or a
song to go there.

## What KROMA can and cannot name

- A song is named when it is on a soundtrack album of the film or the series, under
  dialogue too. A song that no album holds is not named.
- An actor is named when their face is large enough and close to their TMDB photo.
  KROMA names nobody rather than guess.
- The list of film music is one file, the same for every server. It comes from
  [MusicBrainz](https://musicbrainz.org) and [AcoustID](https://acoustid.org). Your
  server downloads the whole file and searches in it at home.

## Troubleshooting

### A film has no line under its title

KROMA has not read it yet, or found nothing in it. Open **Server** > **Tasks** and
look at the last run of **Song recognition** and **Cast on screen**.

### The actors are missing

Check that the **Faces** module is installed and running, under **Server** >
**Modules**. Then run the **Cast on screen** task.

## Next steps

- [Configuration reference](configuration.md)
- [Troubleshooting](troubleshooting.md)
