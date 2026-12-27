#!/usr/bin/env bash
set -euo pipefail
OUT=$1
film() {
  local dir=$1 name=$2 label=$3 colour=$4 seconds=$5 codec=$6
  mkdir -p "$dir"
  printf '1\n00:00:01,000 --> 00:00:20,000\nSubtitle of %s, first\n\n2\n00:00:21,000 --> 00:01:20,000\nSubtitle of %s, second\n' "$label" "$label" > /tmp/lab.fr.srt
  sed 's/Subtitle/Sous-titre/' /tmp/lab.fr.srt > /tmp/lab.en.srt
  ffmpeg -v error -y -f lavfi -i "testsrc2=s=640x360:r=24:d=$seconds" -f lavfi -i "sine=f=330:d=$seconds" \
    -i /tmp/lab.fr.srt -i /tmp/lab.en.srt -map 0:v -map 1:a -map 2 -map 3 \
    -c:v libx264 -preset ultrafast -g 48 -pix_fmt yuv420p -c:a aac -b:a 96k -c:s "$codec" \
    -metadata:s:a:0 language=fre -metadata:s:s:0 language=eng -metadata:s:s:1 language=fre "$dir/$name"
  ffmpeg -v error -y -f lavfi -i "color=c=$colour:s=600x900" -frames:v 1 "$dir/poster.jpg"
}
film "$OUT/Movies/Heat (1995)" "Heat (1995).mkv" Heat orange 90 srt
film "$OUT/Movies/Mission Impossible (1996)" "Mission Impossible (1996).mkv" Mission red 60 srt
film "$OUT/Movies/Amélie (2001)" "Amélie (2001).mp4" Amelie green 60 mov_text
film "$OUT/Series/Severance/Season 01" "Severance S01E02 Half Loop.mkv" Severance blue 60 srt
