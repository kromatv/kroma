#!/usr/bin/env bash
# Take the symbol names out of the frameworks an archive embeds, and keep them in
# its dSYMs. Xcode strips what it links, but copies a prebuilt framework as it
# came. Apple gets the dSYMs with the .ipa, so a crash report still names the
# function: docs/reference/apple-app-symbols.md has the sizes and how to read one.
#
#   ios-strip-frameworks.sh KROMA.xcarchive
set -euo pipefail

archive="$1"
app=$(find "$archive/Products/Applications" -maxdepth 1 -name '*.app')
symbols="$archive/dSYMs"
mkdir -p "$symbols"

uuid_of() {
  local file="$1"
  dwarfdump --uuid "$file" | awk '{ print $2; exit }'
}

# Stripping breaks a signature, and the app's covers its frameworks: both are
# signed again with the certificate the archive was made with.
identity=$({ codesign -dvv "$app" 2>&1 || true; } | sed -n '/^Authority=/{s///p;q;}')
sign() {
  local bundle="$1"
  codesign --force --sign "${identity:--}" \
    --preserve-metadata=identifier,entitlements,flags "$bundle"
}

known=$(find "$symbols" -name '*.dSYM' -exec dwarfdump --uuid {} +)
before=$(du -sk "$app" | cut -f1)
for framework in "$app"/Frameworks/*.framework; do
  name=$(basename "$framework" .framework)
  binary="$framework/$name"
  if [[ "$known" != *"$(uuid_of "$binary")"* ]]; then
    # A warning for each object file its maker had, which nobody here does.
    dsymutil "$binary" -o "$symbols/$name.framework.dSYM" 2>&1 | { grep -v '^warning:' || true; }
  fi
  strip -S -x "$binary"
  sign "$framework"
done
sign "$app"
codesign --verify --deep --strict "$app"
echo "$(basename "$app"): $((before / 1024)) MB before, $(($(du -sk "$app" | cut -f1) / 1024)) MB after"
