set -euo pipefail
export LAB_LIMIT_AT=${LAB_LIMIT_AT:?}
KEEP=${1:?folder to keep the results in}
cd "$(git rev-parse --show-toplevel)"
say() { echo "$(date -u +%H:%M:%S) $*"; }
rm -rf /tmp/bundles /tmp/lag-out /tmp/lag-apps
mkdir -p /tmp/bundles /tmp/lab-app "$KEEP"
say "install"
bun install --frozen-lockfile > /tmp/lab-install.log 2>&1
[ -x /tmp/lab-py/bin/python3 ] || { python3 -m venv /tmp/lab-py && /tmp/lab-py/bin/pip install --quiet pillow; }
if [ ! -d /tmp/lab-app/KROMA.app ]; then
  echo "no built app in /tmp/lab-app"
  exit 1
fi
say "bundles"
for variant in main viewmask noblur; do
  bash .github/lag/bundle.sh "$variant" "/tmp/bundles/$variant" > "/tmp/lab-bundle-$variant.log" 2>&1
  git checkout -q -- clients/mobile/src packages/ui/src
done
say "bundles done"
say "scenes"
LAB_PYTHON=/tmp/lab-py/bin/python3 LAB_ROUNDS=1 LAB_OWN_DEVICE=1 bash .github/lag/scenes.sh > /tmp/lab-scenes.log 2>&1 || true
cp -R /tmp/lag-out/. "$KEEP/"
say "done"
for result in /tmp/lag-out/*/*/result.jsonl; do
  /tmp/lab-py/bin/python3 - "$result" <<'P'
import json, sys
folder = '/'.join(sys.argv[1].split('/')[-3:-1])
for line in open(sys.argv[1]):
    r = json.loads(line)
    ui = r['ui']
    print(folder, r['name'], 'main', round(r['threads'].get('main', 0)), 'longest', round(ui['longest']), 'over50', ui['over50'], 'lost', round(ui['lost']), 'gaps', ' '.join(r['uiGaps'][:8]))
P
done
