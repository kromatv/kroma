#!/usr/bin/env bash
set -uxo pipefail
archive=$1; app=$archive/Products/Applications/KROMA.app; w=$(mktemp -d); kc=$w/lab.keychain-db; name="KROMA Lab (TEAM123456)"
cat > "$w/c.cnf" <<C
[req]
distinguished_name=dn
x509_extensions=e
prompt=no
[dn]
CN=$name
[e]
basicConstraints=critical,CA:false
keyUsage=critical,digitalSignature
extendedKeyUsage=critical,codeSigning
C
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -keyout "$w/k.pem" -out "$w/c.pem" -config "$w/c.cnf"
openssl pkcs12 -export -legacy -inkey "$w/k.pem" -in "$w/c.pem" -out "$w/c.p12" -passout pass:lab || openssl pkcs12 -export -inkey "$w/k.pem" -in "$w/c.pem" -out "$w/c.p12" -passout pass:lab
security create-keychain -p lab "$kc"; security unlock-keychain -p lab "$kc"
security import "$w/c.p12" -k "$kc" -P lab -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k lab "$kc" > /dev/null
security list-keychain -d user -s "$kc" login.keychain-db
sudo security authorizationdb write com.apple.trust-settings.admin allow
sudo security add-trusted-cert -d -r trustRoot -p codeSign -k /Library/Keychains/System.keychain "$w/c.pem"
security find-identity -p codesigning "$kc"
for f in "$app"/PlugIns/*.appex "$app"/Frameworks/*.framework "$app"; do codesign --force --sign "$name" "$f"; done
codesign -dvv "$app" 2>&1 | grep -E "Authority|Identifier|flags"
bash .github/scripts/ios-strip-frameworks.sh "$archive"; echo "strip with a certificate: exit $?"
for f in "$app"/PlugIns/*.appex "$app/Frameworks/hermesvm.framework" "$app"; do echo "$f"; codesign -dvv "$f" 2>&1 | grep -E "Authority|Identifier|flags"; done
codesign --verify --deep --strict -vv "$app"
