#!/usr/bin/env bash
# Archives the iOS app for the given release profile.
#   scripts/ios-archive.sh <testflight|prod> unsigned   CI/PR check: no signing at all
#   scripts/ios-archive.sh <testflight|prod> upload     sign with an App Store Connect API key and upload to TestFlight
# "upload" needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH (path to the .p8 file),
# and appleTeamId in release.config.json. Run npm run cap:sync:<profile> first.
# "prod upload" works only from the version tag's GitHub Actions run (testflight.yml).
set -euo pipefail
PROFILE="${1:?profile: testflight or prod}"
MODE="${2:?mode: unsigned or upload}"
cd "$(dirname "$0")/.."
VERSION=$(node -p 'require("./release.config.json").version')
if [ "$PROFILE/$MODE" = prod/upload ] && [ "${GITHUB_REF_TYPE:-}/${GITHUB_REF_NAME:-}" != "tag/v$VERSION" ]; then
  echo "✖ Production builds are uploaded only by pushing the tag v$VERSION. See RELEASE.md." >&2
  exit 1
fi
ARCHIVE="build/MesterMaler-${PROFILE}.xcarchive"
rm -rf "$ARCHIVE"
node scripts/release.js check "$PROFILE"

COMMON=(-project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath "$ARCHIVE")

if [ "$MODE" = unsigned ]; then
  xcodebuild "${COMMON[@]}" archive CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" | tail -n 20
  node scripts/release.js verify-archive "$ARCHIVE" "$PROFILE"
  exit 0
fi

if [ "$MODE" != upload ]; then echo "unknown mode $MODE" >&2; exit 2; fi
missing=()
for v in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_PATH; do [ -n "${!v:-}" ] || missing+=("$v"); done
if [ ${#missing[@]} -gt 0 ]; then
  echo "✖ Cannot sign and upload: missing ${missing[*]}. See RELEASE.md, Rotate keys." >&2
  exit 1
fi
[ -f "$ASC_KEY_PATH" ] || { echo "✖ ASC_KEY_PATH does not point to a .p8 file" >&2; exit 1; }
TEAM=$(node -e 'console.log(require("./release.config.json").appleTeamId)')
AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")

# Archive unsigned and let -exportArchive do all the signing (cloud-managed
# Apple Distribution certificate + App Store profile, created via the API key).
# Signing the archive itself would need an Apple Development certificate, whose
# private key is lost with each throwaway CI machine, and a registered device.
xcodebuild "${COMMON[@]}" archive CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" DEVELOPMENT_TEAM="$TEAM" | tail -n 20
node scripts/release.js verify-archive "$ARCHIVE" "$PROFILE"
# Google's prebuilt frameworks (GoogleMobileAds, UserMessagingPlatform) arrive
# signed; the unsigned build strips them, leaving a broken ad-hoc signature that
# -exportArchive keeps and App Store Connect rejects (90035). Remove it, so they
# are signed at export like the frameworks built from source.
for fw in "$ARCHIVE"/Products/Applications/App.app/Frameworks/*.framework; do
  if codesign -d "$fw" >/dev/null 2>&1; then
    codesign --remove-signature "$fw"
    echo "removed leftover signature: $(basename "$fw")"
  fi
done

cat > build/ExportOptions.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>${TEAM}</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist build/ExportOptions.plist -exportPath build/export "${AUTH[@]}" > build/export.log 2>&1 || {
  tail -n 40 build/export.log
  # Apple closes a version once it has been released.
  if grep -qiE '90062|90186|train version|must contain a higher version' build/export.log; then
    echo "::error title=Version already released::Apple accepts no more builds for $VERSION. Raise version in release.config.json and merge again."
  fi
  exit 1
}
tail -n 20 build/export.log
echo "✔ Uploaded to App Store Connect. It appears in TestFlight after Apple's processing."
