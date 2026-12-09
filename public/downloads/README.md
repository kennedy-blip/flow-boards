# APK artifacts

The GitHub Actions workflow writes `flow-boards.apk` and `flow-boards.apk.sha256` here after a successful Android build. No placeholder APK is committed. The Download Hub falls back to an honestly labeled bootstrap ZIP when the CI artifact is unavailable.
