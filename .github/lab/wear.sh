#!/usr/bin/env bash
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
cp "$HERE/lab.tsx" clients/mobile/src/lab.tsx
cp "$HERE/lab-keys.ts" clients/mobile/src/lab-keys.ts
python3 - <<'PY'
import subprocess
path = 'clients/mobile/src/app/_layout.tsx'
text = open(path).read()
if 'LabDriver' not in text:
    assert text.count('<NotificationStream />') == 1
    text = text.replace('<NotificationStream />', '<NotificationStream />\n                  <LabDriver />')
    text = text.replace("import { useNotificationStream }", "import { LabDriver } from '#mobile/lab';\nimport { useNotificationStream }", 1)
    open(path, 'w').write(text)
names = subprocess.run(['grep', '-rlE', "from '(expo-secure-store|#mobile/lab-keys)'", 'clients/mobile/src'], capture_output=True, text=True).stdout.split()
names = [n for n in names if '.test.' not in n and '.fixture.' not in n]
for name in names:
    source = open(name).read()
    open(name, 'w').write(source.replace("from 'expo-secure-store'", "from '#mobile/lab-keys'"))
print('  keys kept in a file by', len(names), 'sources')
assert len(names) >= 3
PY
