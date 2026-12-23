/** What a new machine is told. `seed` is the relay's own secret key in base64, and `programs`
 *  where it asks which program it should run. */
export interface Start {
  name: string;
  zone: string;
  issuer: string;
  reports: string;
  programs: string;
  seed: string;
}

const UNITS = `cat > /etc/systemd/system/kroma-relay-update.service <<'END'
[Unit]
Description=Runs the relay program KROMA+ names
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/kroma-relay-update
END
cat > /etc/systemd/system/kroma-relay-update.timer <<'END'
[Timer]
OnCalendar=*:0/15
RandomizedDelaySec=5min
[Install]
WantedBy=timers.target
END
`;

const updater = (programs: string) => `cat > /usr/local/sbin/kroma-relay-update <<'END'
#!/bin/sh
set -eu
program=$(curl -fsS --max-time 60 --retry 5 --retry-all-errors '${programs}')
[ "$program" != "$(cat /etc/kroma-relay.program 2>/dev/null)" ] || exit 0
sha256=\${program%% *}
url=\${program##* }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
curl -fsSL --max-time 300 --retry 5 --retry-all-errors --proto '=https' -o relay.tar.xz "$url"
echo "$sha256  relay.tar.xz" | sha256sum --quiet -c -
tar -xJf relay.tar.xz
kroma-relay/install.sh
echo "$program" > /etc/kroma-relay.program
END
chmod 700 /usr/local/sbin/kroma-relay-update
`;

/** The script a new machine runs once, as root. It makes a relay of it that nobody signs in to:
 *  the system takes its own security updates, and the relay follows the program that
 *  `GET /v1/relay/program` names. */
export const firstStart = ({ name, zone, issuer, reports, programs, seed }: Start) => `#!/bin/sh
set -eu
systemctl mask --now ssh.socket ssh.service

cat > /etc/apt/apt.conf.d/60kroma-relay <<'END'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "03:00";
END

cat > /etc/kroma-relay.env <<'END'
KROMA_RELAY_NAME=${name}
KROMA_RELAY_ZONE=${zone}
KROMA_RELAY_ISSUERS=${issuer}
KROMA_RELAY_REPORTS=${reports}
END

useradd --system --no-create-home --shell /usr/sbin/nologin kroma-relay
install -d -m 700 -o kroma-relay -g kroma-relay /var/lib/kroma-relay
echo '${seed}' | base64 -d > /var/lib/kroma-relay/key
chown kroma-relay:kroma-relay /var/lib/kroma-relay/key
chmod 600 /var/lib/kroma-relay/key

${updater(programs)}
${UNITS}systemctl daemon-reload
systemctl enable --now kroma-relay-update.timer
systemctl start kroma-relay-update.service
`;
