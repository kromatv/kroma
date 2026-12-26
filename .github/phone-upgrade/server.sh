set -euo pipefail
HOME_DIR=$1
API=http://localhost:4040/api
mkdir -p "$HOME_DIR/data" "$HOME_DIR/media/Big Night (2001)"
ffmpeg -loglevel error -y -f lavfi -i testsrc2=size=1280x720:rate=24 -f lavfi -i sine=440 -t 90 \
  -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac "$HOME_DIR/media/Big Night (2001)/Big Night (2001).mp4"
if [ -n "${KROMA_BIN:-}" ]; then
  KROMA_DATA_DIR=$HOME_DIR/data KROMA_PORT=4040 KROMA_MEDIA_DIRS=$HOME_DIR/media "$KROMA_BIN" > "$HOME_DIR/server.log" 2>&1 &
else
  docker run -d --name kroma -p 4040:4040 -e KROMA_MEDIA_DIRS=/media \
    -v "$HOME_DIR/data:/data" -v "$HOME_DIR/media:/media" ghcr.io/kromatv/kroma:latest > /dev/null
fi
for _ in $(seq 60); do curl -sf -m 2 "$API/health" && break; sleep 1; done
echo
TOKEN=$(curl -sf "$API/auth/register" -H 'content-type: application/json' \
  -d '{"email":"owner@kroma.test","username":"owner","password":"lab-password-1"}' | jq -r .token)
for _ in $(seq 60); do
  ID=$(curl -sf "$API/movies" -H "authorization: Bearer $TOKEN" | jq -r '[.[]|select((.title // "")|test("Big Night"))][0].id // empty')
  [ -n "$ID" ] && break
  sleep 1
done
echo "$ID" > "$HOME_DIR/item"
echo "server ready, film $ID"
