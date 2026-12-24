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

far=kroma-relay-far.service
wanted=$(systemctl is-enabled "$far" 2>/dev/null || true)
[ -f "$here/kroma_far.o" ] || wanted=disabled
if [ "$wanted" != disabled ]; then
  install -D -m 755 "$here/far" /usr/local/lib/kroma-relay/far
  install -D -m 644 "$here/kroma_far.o" /usr/local/lib/kroma-relay/kroma_far.o
  install -m 644 "$here/$far" "/etc/systemd/system/$far"
fi

systemctl daemon-reload
if [ "$wanted" != disabled ]; then
  systemctl --quiet enable "$far"
  systemctl restart "$far" || echo "visitors far away get the kernel's own BBR" >&2
fi
running=$(systemctl list-units --plain --no-legend --state=active 'kroma-relay@*' | cut -d ' ' -f 1 | head -n 1)
next=kroma-relay@blue.service
[ "$running" != "$next" ] || next=kroma-relay@green.service
systemctl start "$next" || { systemctl stop "$next"; exit 1; }
[ -z "$running" ] || systemctl stop --no-block "$running"
systemctl --quiet enable "$next"
[ -z "$running" ] || systemctl --quiet disable "$running"
