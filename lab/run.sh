#!/bin/bash
set -u
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 300 -subj /CN=localhost \
  -addext "subjectAltName=DNS:localhost" -addext "extendedKeyUsage=serverAuth" -addext "basicConstraints=critical,CA:TRUE" 2>/dev/null
sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain cert.pem
node serve.mjs > server.log 2>&1 &
swiftc -O main.swift -o lab 2>&1 | grep -E "error" ; sleep 1
curl -s -o /dev/null -w "curl %{http_version} %{http_code}\n" --cacert cert.pem "https://localhost:8443/f?case=curl&lane=0" --max-time 1
perl -e 'alarm 420; exec @ARGV' ./lab
echo "---- server"; cat server.log
