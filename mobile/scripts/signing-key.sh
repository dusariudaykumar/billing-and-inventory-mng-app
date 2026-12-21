#!/usr/bin/env bash
set -euo pipefail
umask 077
mkdir -p "$HOME/.config/srd-app"
cd "$HOME/.config/srd-app"
exec 9>signing.lock
flock 9
if [[ ! -e release.jks && ! -e signing.properties ]]; then
  export SRD_PASSWORD="$(openssl rand -hex 32)"
  keytool -genkeypair -keystore release.jks -storetype PKCS12 -alias srd \
    -keyalg RSA -keysize 4096 -validity 10000 -dname 'CN=SRD Billing' \
    -storepass:env SRD_PASSWORD -keypass:env SRD_PASSWORD
  printf 'password=%s\n' "$SRD_PASSWORD" > signing.properties
fi
if [[ ! -s release.jks || ! -s signing.properties ]]; then
  echo 'Restore the missing signing key or properties file from your backup.' >&2
  exit 1
fi
chmod 600 signing.properties release.jks
