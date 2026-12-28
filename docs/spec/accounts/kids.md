# KROMA Kids and maturity ratings

Status: **SHIPPED** in part, from [RFC 696](../../rfcs/696-kroma-kids.md). Sections carry
their own status below, and requirements carry theirs.

What age each title is rated for, how a profile is kept below an age, and the profile a
household makes for a child. The model is the one Netflix and YouTube Kids already taught
parents: a Kids profile on the picker, a maturity level per profile, and titles blocked or
allowed one by one.

A **profile** here is what the picker shows: an account (ACCT-1). A Kids profile is an
account too, so ACCT-4 holds. What sets it apart is that it has no credential of its own.

## A title's age rating

Status: **SHIPPED** in part; each requirement carries its own.

**ACCT-101** (SHIPPED) - The server keeps, for each title, the label every country's rating
system gave it, for each country the metadata provider knows.

**ACCT-102** (SHIPPED) - Each label carries the minimum age it stands for, from one table
that covers every system the provider returns
([`docs/reference/content-ratings.md`](../../reference/content-ratings.md)). A label that is
not a rating, such as "not rated" or "exempt", has no age.

**ACCT-103** (SHIPPED) - A show's rating is the rating of every one of its episodes.

**ACCT-104** (SHIPPED) - Every account has a ratings country. It starts as the household's
(ACCT-154), and a person changes their own in their settings.

**ACCT-154** (SHIPPED) - The household has a ratings country, an admin setting beside the
metadata language. Until an admin picks one, it is the region of the owner's locale when
that locale names one, so `fr-CH` gives Switzerland, and otherwise the country the metadata
language names.

**ACCT-150** (SHIPPED) - An admin sets a Kids profile's ratings country among its
restrictions, behind the same confirmation as its ceiling (ACCT-116), since nobody signs in
to it to change its settings.

**ACCT-155** (SHIPPED) - A Kids profile an admin creates takes that admin's ratings country.
The create form shows it, on every surface, and the admin may pick another there.

**ACCT-105** (AGREED) - A title shows its rating as a badge holding the label of the
reader's ratings country.

**ACCT-106** (AGREED) - A title that country never rated borrows another country's label,
and the badge names that country. It borrows from the server's metadata country first, then
the United States, then the first other country, in alphabetical order, that rated it.

**ACCT-107** (SHIPPED) - A title no country rated shows no badge.

**ACCT-108** (SHIPPED) - The badge is on a title's detail page, on the home's hero and on
the phone's billboard, on web, television, phone and desktop, and it looks the same on each.

## A maturity ceiling

Status: **SHIPPED** on the server, and in the web and desktop apps, where an admin sets a
profile's level and a person picks their ratings country. The television and phone apps
have no screen for either yet; they show only what the server lets through.

A ceiling is chosen from six levels, the ones Netflix uses: **All**, **7+**, **10+**,
**13+**, **16+** and **18+**. All, 7+ and 10+ are the kids levels.

**ACCT-109** (SHIPPED) - Every profile carries one of the six levels. 18+ is the default, and
it hides nothing. A profile at any other level is under a ceiling.

**ACCT-110** (SHIPPED) - A ceiling compares ages, never labels. A title passes when the age
of the rating its badge shows to that profile is at or below the level. All is age 0.

**ACCT-111** (SHIPPED) - Under a ceiling, a title with no rating does not pass. A title the
server does not hold counts as unrated.

**ACCT-156** (SHIPPED) - A title enriched before every country's label was kept carries one
bare label, picked for the country the metadata language names. A ceiling reads that label
only for a profile whose ratings country is that country. For any other profile the title
counts as unrated until it has every country's labels.

**ACCT-157** (SHIPPED) - The server fetches every country's labels for those titles in the
background, through the metadata job queue and its rate limits, and the job shows its
progress as every other job does.

**ACCT-112** (SHIPPED) - A title that does not pass is absent for that profile from browse,
search, every home row, recommendations, a person's page and its watch state.

**ACCT-113** (SHIPPED) - A title that does not pass is refused by its id on every route that
presents the profile's session, deep links and media bytes included (ACCT-35). It refuses
exactly as an ungranted title does (ACCT-34), so probing cannot tell a title kept from this
profile apart from one that was never scanned.

**ACCT-114** (SHIPPED) - A changed ceiling bites on the profile's next request, on every
device it is signed in on.

**ACCT-115** (SHIPPED) - Only an admin sets a profile's ceiling. No profile can change its
own.

**ACCT-116** (SHIPPED) - An admin confirms their own password before changing a ceiling, as
Netflix asks for the account password. One confirmation covers the rest of that visit to
the profile's restrictions.

**ACCT-151** (SHIPPED) - A ceiling, a block and an allow bind only a profile with no
management right. A profile that can manage users, libraries, settings, requests or reports
reaches every title through the console, so the server refuses to put one under a ceiling
or block a title for it, and what is stored stops binding while the profile holds such a
right.

**ACCT-152** (SHIPPED) - An inbox leaves out the notifications about a title the profile may
not see.

**ACCT-153** (AGREED) - A push notification about a title the profile may not see is not
sent to its devices.

The artwork edge ACCT-35 records holds here too: someone who already has a hidden title's
id can fetch its cover. None of its bytes.

## Blocking and allowing a title

Status: **SHIPPED** on the server, and in the web and desktop apps, where an admin blocks
and allows titles from a member's restrictions.

**ACCT-117** (SHIPPED) - An admin can block a title for one profile. A blocked title is kept
from that profile as ACCT-112 and ACCT-113 say, whatever its rating and whether or not the
profile is under a ceiling.

**ACCT-118** (SHIPPED) - An admin can allow a title for one profile. An allowed title passes
that profile's ceiling, rated or not.

**ACCT-119** (SHIPPED) - A title is blocked or allowed for a profile, never both. Setting one
clears the other.

**ACCT-120** (SHIPPED) - A block or an allow on a show covers every episode of it.

**ACCT-121** (SHIPPED) - Blocks and allows sit behind the same confirmation as the ceiling
(ACCT-116).

## A Kids profile

Status: **SHIPPED** in part, on the server and on every picker: web, desktop, television
and phone. Each requirement carries its own. The form that creates one asks for no avatar
yet: the server picks it, as for any new account (ACCT-205), and an admin changes it
afterwards (ACCT-209).

**ACCT-122** (AGREED) - An admin creates a Kids profile under Users, with a name and an
avatar. It has no email, no password, no passkey, no sign-in provider and no invitation.

**ACCT-209** (SHIPPED) - An admin picks another avatar for a Kids profile among its settings
under Users, on the web and in the phone app, from the avatars anyone chooses from
(ACCT-206) and with no photo. The profile's own session cannot (ACCT-137), and an admin
never changes the picture of an account a person signs in to.

**ACCT-123** (SHIPPED) - Creating it picks its ceiling among the kids levels, with none
preselected. YouTube Kids' bands map onto them: 4 and under is All, 5 to 8 is 7+, 9 to 12
is 10+.

**ACCT-124** (SHIPPED) - Its library visibility is set like any account's (ACCT-20).

**ACCT-125** (SHIPPED) - Nobody can sign in to a Kids profile, by any means, as nobody can
sign in to a waiting account (ACCT-95).

**ACCT-126** (SHIPPED) - A device on which a member of this server is signed in lists the
server's Kids profiles on its picker. Opening one gives that device a session of the Kids
profile (ACCT-6), which its device list shows like any other. A phone leaves out the ones a
person took off its picker (ACCT-219).

**ACCT-127** (SHIPPED) - The owner's account can never be a Kids profile, and a Kids profile
holds no right beyond watching: it can never be made admin, nor be let make requests.

**ACCT-128** (SHIPPED) - An existing account cannot become a Kids profile. It has a
credential of its own, and a person would lose their sign-in.

**ACCT-129** (AGREED) - A Kids profile carries the KROMA Kids logo on its avatar, on the
picker and wherever its avatar is drawn.

**ACCT-130** (SHIPPED) - A Kids profile whose ceiling an admin raises above 10+ loses the
Kids experience. It still has no credential and still opens from the picker.

## Leaving a Kids profile

Status: **SHIPPED** on the server and on every picker. A television or a phone adds a Kids
profile from its picker as the web does: the admin signed in there enters their profile,
its PIN first, and a short form asks for a name and a level and grants every library.

**ACCT-131** (SHIPPED) - Leaving a Kids profile goes to the picker. There is no exit lock of
its own: a profile with a PIN asks for it there, as it always does.

**ACCT-132** (SHIPPED) - The picker draws a lock on every profile that asks for a PIN, on
every surface.

**ACCT-133** (SHIPPED) - Creating a Kids profile offers the admin, in the same flow, to set a
profile PIN when theirs has none.

**ACCT-134** (SHIPPED) - Every other adult on the server whose profile has no PIN is told in
their inbox that a Kids profile now exists, with a way to set a PIN. Each is told once,
however many Kids profiles follow.

**ACCT-135** (SHIPPED) - A device's picker adds a Kids profile only while an admin is signed
in on it, and asks that admin's profile PIN first when the admin has one.

Without a PIN on the adult profiles of a device, the way out of Kids is one press deep.
That is a choice the household makes, and the product says so the moment it matters
rather than locking every profile on its behalf.

## The Kids experience

Status: **SHIPPED** on the server and on every surface: web, desktop, television and phone.

**ACCT-136** (SHIPPED) - A Kids session wears the KROMA Kids look: the KROMA Kids logo in
place of KROMA's, and a simpler, friendlier theme, on every surface.

**ACCT-137** (SHIPPED) - A Kids session has no admin, no Store, no requests, no account
settings and no way to sign another device in, and the server refuses those routes to its
session. Its player languages stay its own.

**ACCT-138** (SHIPPED) - A Kids session never shows a title the server does not hold.

**ACCT-139** (SHIPPED) - A Kids session shows no module page, and the server refuses module
routes to its session. A module draws its own pages, and the core cannot filter what they
show.

**ACCT-140** (SHIPPED) - Search stays on in a Kids session and finds only what the profile
may see (ACCT-112).

A Kids session may watch together on titles it may see. It sends and sees reactions, and has
no messages (PLAY-135), voices or faces (PLAY-155). That happens in the player, not on a
module page, so ACCT-139 does not stand in its way.

### Titles made for children

Status: **SHIPPED** on the server, so every surface shows only what it lets through.

As on Netflix Kids, a profile at a kids level sees what was made for children, not
everything its rating would allow. A family film and a war drama can share a 10+ rating.

**ACCT-180** (SHIPPED) - A profile at a kids level (All, 7+ or 10+) sees only titles made for
children: a film among whose genres are Animation or Family, and a show among whose genres
are Kids, Family or Animation. The title must pass the profile's ceiling as well.

**ACCT-181** (SHIPPED) - A title among whose genres are Horror, Thriller, Crime or War, or for
a show Crime or War & Politics, never passes a kids level, whatever its rating and its other
genres.

**ACCT-182** (SHIPPED) - Genres are read by the metadata provider's own identifiers, never by
their names, so the rule is the same in every language.

**ACCT-183** (SHIPPED) - A title enriched before its genre identifiers were kept counts as not
made for children until the server fetches them in the background, with its age ratings
(ACCT-157).

**ACCT-184** (SHIPPED) - A title an admin allowed for the profile passes a kids level whatever
its genres, and one an admin blocked never passes (ACCT-117, ACCT-118).

**ACCT-185** (SHIPPED) - 13+, 16+ and 18+ weigh a title's rating alone.

## Later

Status: **DESIGN, NOT IMPLEMENTED**

- **A daily watch timer**, as YouTube Kids has. A parent who wants the screen off leaves the
  Kids profile. The timer needs a clock the server enforces across devices, and nobody has
  asked for it before the ceiling exists.
- **A Kids profile that grows up.** A child who outgrows Kids would keep their watch state
  by becoming a waiting account (ACCT-94) that an invitation opens. Until then an admin
  raises the ceiling (ACCT-130).
- **A rating per season**, as Netflix shows one. The metadata provider rates a show once,
  so the show's rating covers every season (ACCT-103).
- **Content advisories** beside the badge (violence, language). The metadata provider
  carries none.
