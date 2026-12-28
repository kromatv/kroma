# Updates and backups

KROMA checks for a new version of the server every six hours. When one is out,
the administration shows a notice, and **Server** > **Server updates** lists
what changed. How the update installs depends on how you installed the
server.

## Choose a channel

**Server updates** follows one of two channels:

- **Stable**: the tested releases.
- **Canary**: a new build for every change, often several a day. Newer, and
  less tested.

Until you choose, KROMA follows the channel of the build you installed. Change
it on the **Server updates** page.

## Update the server

### Synology package

The package installs updates by itself, when nobody is watching anything. A
film on pause holds an update back for half an hour. To choose the moment
yourself, turn off automatic installation on the **Server updates** page, then
select the update there when it suits you.

### Docker

Download the new image and recreate the container, in the folder of your
compose file:

```bash
docker compose pull
docker compose up -d
```

Your data stays in the data folder or volume. To let the **Server updates**
page install updates for you, run KROMA's host updater beside Docker. It is a
small Python script that you install once on the computer; its setup is in
[server/updater](../../server/updater/README.md#docker-compose-linux-macos-windows-docker-hosts).

If the new version does not start, go back to the one you had, from KROMA 0.1.41
on. Its number is on the
[releases page](https://github.com/kromatv/kroma/releases).

1. Stop the server: `docker compose down`.
2. In your compose file, write that version instead of `latest`, such as
   `ghcr.io/kromatv/kroma:VERSION`.
3. Let it check the database: `docker compose run --rm kroma go-back`. A new
   version can change the database so that the one before no longer reads it. This
   command then puts back the copy KROMA made before the update.
4. Start the server: `docker compose up -d`.

### Synology Container Manager, QNAP, Unraid and TrueNAS

Use your NAS's own way to update a container. Each guide gives it:
[Synology](synology.md#update-the-container) and
[Other NAS](other-nas.md).

## Update the apps

| App | How it updates |
| --- | --- |
| iPhone, iPad, Apple TV | TestFlight installs new versions |
| Android from Google Play | Google Play installs new versions |
| Android from an `.apk` file | install the new file over the old one |
| Samsung TV | `npx @kromatv/installer update`, or install the new `.tpk` (`.wgt` on a 2017 to 2020 TV), signed with the same certificate as before |
| LG TV | `npx @kromatv/installer update`, or install the new `.ipk` |
| macOS, Windows, Linux | the app updates itself |

## Go back to an earlier version of a module

When a module stops working well after an update, install the version you had
before. KROMA then keeps the module on it.

1. Open **Server** > **Modules**, then the module's page.
2. Under **Versions**, select the version to install. **Show more** lists the
   older ones. A version this server cannot run says why.
3. Select **Go back to this version**.

If a newer version converted the module's data, KROMA asks before it changes
anything. **Put the copy back** restores the copy made just before that
conversion. Without a copy, the module starts with no data. In both cases the
current data is set aside on the server, not deleted.

The module stays on that version, even when modules update by themselves. To let
it update again, turn off **Stay on v0.4.0**, with your own version number, under
**Versions**. Turn it on for any module you want to leave as it is.

## Back up your server

Your films and series are never in KROMA's data, so back them up as you
already do. KROMA's data holds your accounts, settings, watch history and
resume positions.

To make a backup:

1. Open **Server** > **Backup**.
2. Under **Export a backup**, select **Export**.
3. Turn on **Encrypt with a password**, and enter a password in
   **Encryption password**.
4. Select **Export**.

KROMA downloads a file named `kroma-backup-DATE.kroma`. Keep it somewhere safe.

> [!WARNING]
> Without a password, the backup holds password hashes and API keys in clear
> text. Always set one, and keep it: you need it to restore.

The backup does not include the catalogue of films and series: a scan rebuilds
it on the machine you restore to.

Only an account with both the **Settings** and **Users** rights sees **Export a
backup** and **Import a backup**, because a backup holds every account. The
account that set up the server has both.

## Back up every night

KROMA can save a backup by itself each night and keep the last seven. It is
off until you turn it on.

1. Open **Server** > **Backup**.
2. Under **Scheduled backups**, turn on **Back up every night**.
3. Select the folder row, then choose a folder on another disk or on a share
   you back up. Until you choose one, KROMA uses the `backups` folder inside
   its data folder.
4. In **Backups kept**, set how many to keep.

KROMA saves `kroma-scheduled-DATE.kroma` at 3:00 and removes the oldest beyond
the number kept. It never removes another file from that folder. To change the
time, select **Change the time** and edit the **Scheduled backup** task.

> [!WARNING]
> A scheduled backup has no password, so it holds password hashes and API keys
> in clear text. Choose a folder only you can read.

If a backup fails, the **Scheduled backup** task shows why under **Server** >
**Tasks**, KROMA sends you a notification, and **Scheduled backups** shows the
reason on the Backup page.

## Restore or move to another machine

1. Install KROMA on the new machine and create a first account.
2. Install the modules you used on the old one: a restore brings back the data of
   the modules that are there.
3. Open **Server** > **Backup**.
4. Under **Import a backup**, select **Import a file** and choose the backup.
5. Enter its password, then select **Restore**.

KROMA restores the accounts, settings and history, then scans your libraries.
If your media folders have another path on the new machine, change them under
**Sources** and scan again.

An account of the backup replaces the one with the same email here. When that
one is yours, you stay signed in, and your password is the one from the old
server.

When the data of a module could not be restored, KROMA names the module. Install
it, then import the same backup again.

A restore keeps the libraries this server already has and adds the ones from
the backup. To make this server an exact copy of the old one instead, turn on
**Reset before restoring**. If that would remove libraries from this server,
KROMA lists them first, and removes them only when you select **Restore and
remove**.
