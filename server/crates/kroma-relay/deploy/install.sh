#!/bin/sh
# Makes a relay of this machine, from the folder it is in: the program, its user, its unit and
# the kernel's settings. /etc/kroma-relay.env has to be there first, docs/relay.md has the list.
# Run again with a newer program, the new relay takes over from the one that runs.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
settings=/etc/kroma-relay.env

[ "$(id -u)" = 0 ] || { echo "only root can install the relay" >&2; exit 1; }
[ -f "$settings" ] || { echo "write $settings first" >&2; exit 1; }

id kroma-relay >/dev/null 2>&1 ||
  useradd --system --no-create-home --shell /usr/sbin/nologin kroma-relay
chmod 600 "$settings"
install -m 755 "$here/kroma-relay" /usr/local/bin/kroma-relay
install -m 644 "$here/kroma-relay@.service" /etc/systemd/system/kroma-relay@.service
install -m 644 "$here/90-kroma-relay.conf" /etc/sysctl.d/90-kroma-relay.conf

sysctl --quiet --load /etc/sysctl.d/90-kroma-relay.conf
card=$(ip -4 route show default | sed -n 's/.* dev \([^ ]*\).*/\1/p' | head -n 1)
[ -z "$card" ] || tc qdisc replace dev "$card" root fq

systemctl daemon-reload
running=$(systemctl list-units --plain --no-legend --state=active 'kroma-relay@*' | cut -d ' ' -f 1 | head -n 1)
next=kroma-relay@blue.service
[ "$running" != "$next" ] || next=kroma-relay@green.service
systemctl start "$next" || { systemctl stop "$next"; exit 1; }
[ -z "$running" ] || systemctl stop --no-block "$running"
systemctl --quiet enable "$next"
[ -z "$running" ] || systemctl --quiet disable "$running"
