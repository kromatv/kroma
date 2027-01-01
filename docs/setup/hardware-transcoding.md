# Hardware transcoding

Most of the time, KROMA sends a video file to the screen exactly as it is. This
is called direct play, and it costs the server almost nothing. KROMA converts a
video only when the screen cannot play it, for example an HEVC film on a TV
that only plays H.264, or a 4K film on a device that stops at 1080p.

That conversion is the one part of KROMA that needs real processing power. On a
NAS, one 4K film converted on the processor can use all of it. A graphics chip
does the same work at a few percent of the processor. This page shows how to
give KROMA access to it.

## What KROMA can use

| Hardware | Name in the log | Where |
| --- | --- | --- |
| Intel graphics, Quick Sync | `qsv` or `vaapi` | most Intel processors, including Intel Synology models |
| AMD graphics, VA-API | `vaapi` | Linux computers with an AMD graphics chip, in Docker or with the AMD driver installed |
| NVIDIA graphics cards | `nvenc` | computers with an NVIDIA card |
| Apple silicon and Intel Macs | `videotoolbox` | macOS, when KROMA runs outside Docker |
| Raspberry Pi 4 | `v4l2m2m` | a Raspberry Pi 4, for pictures up to 1080p |

KROMA tries each one at startup and only uses it if it can convert a test
frame. A chip that is present but that KROMA cannot open counts as missing.

## Check what KROMA uses

Every start, the server log says where conversions run:

```
INFO video re-encodes run on hardware accel="vaapi" reason=h264_vaapi encoded a test frame
```

or, when it found nothing it could use, a line that starts with
`video re-encodes run on the CPU`. Its `reason` names what each method lacked,
for example:

```
WARN video re-encodes run on the CPU reason=every listed device refused a test encode (qsv: /dev/dri/renderD128 is not readable by this user ...)
```

Read the log in KROMA under **Server** > **Logs**, with
`docker compose logs kroma` in Docker, or in
`/var/packages/kroma/var/kroma.log` on the Synology package.

## Synology package

The package sets it up on Intel models. There is nothing to do. See
[Synology: hardware transcoding](synology.md#hardware-transcoding) for the
models that have no graphics chip, or no driver for it.

## Docker with Intel or AMD graphics

KROMA needs three things, and the log line names the one that is missing.

1. **The device.** Pass the graphics device into the container. Check that it
   exists on the computer first: `ls /dev/dri` lists a `renderD128` entry.
2. **The permission to open it.** The device belongs to a group, usually
   `render`, and KROMA's user must be in it. Find the group's ID:

   ```bash
   getent group render | cut -d: -f3
   ```

   On some systems the group is `video`. On a Synology, it is `videodriver`.

3. **Both in the compose file**, under `kroma:`:

   ```yaml
       devices:
         - /dev/dri:/dev/dri
       group_add:
         - "993"
   ```

   Replace `993` with the group ID from step 2.

Recreate the container with `docker compose up -d` and read the log again.

The image carries the Intel and AMD drivers, so nothing else is installed on the
computer.

## Docker with an NVIDIA card

Install the
[NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html)
on the computer, then give the container the card:

```yaml
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: all
              capabilities: [gpu, video]
```

## Docker on a Raspberry Pi 4

The Raspberry Pi 4 has a chip that writes H.264 video. The Raspberry Pi 5 has
none, so it always converts on the processor.

1. Check that the chip is there. On the Raspberry Pi, `ls /dev/video11` prints
   the name back.
2. Find the ID of the `video` group, which owns it:

   ```bash
   getent group video | cut -d: -f3
   ```

3. In the compose file, under `kroma:`, add both:

   ```yaml
       devices:
         - /dev/video11:/dev/video11
       group_add:
         - "44"
   ```

   Replace `44` with the group ID from step 2.

Recreate the container with `docker compose up -d` and read the log again.

The chip writes the new video, and the processor still reads the film. A
1080p film converts well. The chip stops at 1080p, so KROMA converts a larger
picture on the processor, which is slow on a Raspberry Pi.

## Choose by hand

In KROMA, open **Server** > **Transcoding** and select a **Video encoder**.
The list holds **Automatic**, each method that passed its test at startup
under its maker's name (Quick Sync, VA-API, NVENC, VideoToolbox, V4L2), and
**Software (CPU)** for the processor. The choice applies to the next
conversion that starts, with no restart.

To force a method from outside KROMA, or to rule hardware out while you look
for a problem, set `KROMA_HWACCEL` to `qsv`, `vaapi`, `nvenc`, `videotoolbox`,
`v4l2m2m` or `software`. The variable wins over the setting. On a computer
with more than one graphics device, `KROMA_RENDER_NODE` selects the one to
use. See the [configuration reference](configuration.md#transcoding).

## When there is no graphics chip

Without hardware, KROMA converts on the processor. That works for 1080p on
most machines, and is slow for 4K. Two things help more than any setting:

- Play on a screen that supports the file. Then KROMA converts nothing.
- Keep the number of conversions at once low with `KROMA_MAX_TRANSCODES`. A
  request past the limit is refused, so the screen says so instead of
  stuttering.

## KV1, for films that keep their picture (beta)

Most films a screen cannot open as they are keep their picture. Only the file
around it changes, or the sound. ffmpeg does that work, and KV1, KROMA's own
video engine, can do it instead: it makes each piece of the film when the
player asks for it, and writes nothing to the disk. On a Synology with an
Intel Celeron J3455, one minute of a 4K film with its sound converted takes
0.9 seconds of the processor instead of 2.8.

It is off until you turn it on under **Server** > **Features**, for yourself
first or for everyone. It reads MKV and MP4 files with AAC, Dolby, DTS, TrueHD,
FLAC or Opus sound. Any other file plays as before, and a picture that has to be
converted still is on the hardware above.

On a television that reads Dolby, sound it cannot play as it is, such as DTS or
TrueHD, becomes Dolby Digital 5.1 instead of stereo. A soundbar or a receiver
then plays it on all its speakers. In the player's sound settings, **Standard**,
**Night mode** and **Boost** keep the six speakers too, and bring the speech of
every film to about the same level once KROMA has measured it. The apps for
Samsung, LG, Apple TV and Android TV have these three only while KV1 is on. If
you hear stereo, set the television's digital sound output to **Pass-through** or
**Auto**.

A browser on a computer with six speakers or more gets the six channels too, as
AAC. Google Cast and a computer with two speakers get stereo.

With it on, the players also show the subtitles of a Blu-ray or a DVD in an MKV
file. Those are pictures rather than text, and without KV1 they are listed but
cannot be chosen.
