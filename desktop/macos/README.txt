Muse4AI for macOS - EXPERIMENTAL
================================
AI agent bridge - works with Muse. Open source (MIT). Research, non-commercial. Not affiliated with Meta.

This is a preview of the same app as Windows and Linux for Apple-silicon Macs (arm64).
Each release is built, installed, started and quit on a macOS runner. We have not verified signing in to the real
Muse on a Mac. The preview limitations below still apply, even when the app is signed and notarized.
[adhoc] This build is NOT signed with an Apple developer ID and NOT notarized; macOS warns before the first start.
[signed] This app is signed with an Apple Developer ID and notarized. The installer script is still unsigned.
[signed] You can also drag Muse4AI.app into Applications without running the script.

INSTALL
  1. Unzip. In the folder, double-click "Install Muse4AI.command". macOS refuses it the first time because the
     script is not signed:
       macOS 15 and later: open System Settings > Privacy & Security, scroll to Security, press "Open Anyway" beside
                           "Install Muse4AI.command", then confirm.
       macOS 13 and 14:    right-click the file > Open > Open.
  2. It asks a running Muse4AI to quit, copies the new app beside the installed one, removes the download
     quarantine, keeps a Developer ID signature (or signs ad hoc otherwise), then puts it in place and opens it.
     If anything fails on the
     way, the copy you had stays. Your data is kept.
     It installs to /Applications, or to ~/Applications when your account may not change /Applications.
  By hand: first quit Muse4AI from its menu bar icon, then move the old Muse4AI.app to the Trash. Do not merge the
  new app into the old bundle. Your data is outside the app and stays. In Terminal (from the unzipped folder):
    apps="/Applications"
    [ -w "$apps" ] || apps="$HOME/Applications"
    mkdir -p "$apps"
    [ ! -e "$apps/Muse4AI.app" ] || { echo "Move the old app to Trash first"; exit 1; }
    ditto Muse4AI.app "$apps/Muse4AI.app"
    xattr -cr "$apps/Muse4AI.app"
[adhoc]     codesign --force --deep --sign - "$apps/Muse4AI.app"
[signed]   Do not re-sign the app: that would replace the Developer ID signature.
  Check the download first: shasum -a 256 Muse4AI-*-mac-arm64.zip
  Compare the result with the macOS zip's SHA-256 at https://muse4ai.andrewbabo.com/download .
  The optional .sha256 file is at https://github.com/andrew-babo/muse4ai/releases ; with it use shasum -a 256 -c.

THE KEYCHAIN
  Proxy passwords, the tunnel token and signing keys are encrypted with the macOS keychain ("Muse4AI Safe Storage").
  After installing a new build macOS may ask once for your login password to let Muse4AI read that item:
  choose "Always Allow".
[adhoc]   An ad hoc signature changes with every build, so the question can return after each update.
[signed]   This installer preserves the Developer ID signature and its notarization ticket.

WHERE THINGS ARE
  Data            ~/Library/Application Support/MuseStudio
  Agent API       http://127.0.0.1:47821 (MCP at /mcp), off until you turn it on in Settings > API & agent
  Command line    <installed app>/Contents/Resources/cli/muse4ai --help (also works in ~/Applications)
                  To type just "muse4ai", link it into a folder on your PATH (asks for your password):
                    app="/Applications/Muse4AI.app"
                    [ -d "$app" ] || app="$HOME/Applications/Muse4AI.app"
                    sudo mkdir -p /usr/local/bin
                    sudo ln -sf "$app/Contents/Resources/cli/muse4ai" /usr/local/bin/muse4ai

NOT ON macOS YET
  - Remote access (tunnel) and "Domain pointing to this machine" with the built-in HTTPS (Caddy): their helper
    programs are downloaded only for Windows and Linux. An HTTPS proxy of your own in front of 127.0.0.1:47821 works.
  - In-app updates are Windows-only: install a new build with the same script.
  - "Open when you sign in" has not been checked on a Mac yet.
  - Only Apple silicon (arm64) is built and started by our tests. There is no Intel build to download.

UNINSTALL
  Quit Muse4AI (menu bar icon > Quit), then move /Applications/Muse4AI.app to the Trash.
  Your data stays in ~/Library/Application Support/MuseStudio until you delete that folder.
