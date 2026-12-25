# DiaCare Clinical 1.2.0

Offline Android app for clinics looking after people with high blood pressure and diabetes. Package `com.diacare.clinical`, Android 7.0 or later.

- `www/` screens and rules. `core.js` holds storage, roles and all clinical limits; `forms.js` the entry forms; `app.js` the screens; `guide.js` the conditions guide; `shot.js` the screenshot tool; `files.js` PDF, Excel and backup.
- `android/` the Android side: encrypted record store, file sharing, icon, build script.
- `test/run.mjs` automated test in a phone-sized browser. In `lib/` run `npm install`, then `node test/run.mjs`.

Build: `android/build.sh` on Ubuntu with `openjdk`, `aapt`, `dalvik-exchange`, `zipalign`, `apksigner` and `android-sdk-platform-23` installed. Raise `versionCode` and `versionName` in `android/AndroidManifest.xml` for each release.

## Browser version, for testing only

`python3 web/build.py` rebuilds `docs/` from `www/`. GitHub Pages serves it at https://obedopponggyamfi.github.io/diacare-clinical/. Do not enter real patients there. Test with `node test/web.mjs`.

**Signing key:** `android/release.jks` and `android/keystore-password.txt`. Every update must be signed with this key or phones will refuse it. Keep them private and never put them on GitHub (`.gitignore` leaves them out).

Third party: jsPDF and jsPDF-AutoTable (MIT), Atkinson Hyperlegible Next and Noto Sans (SIL Open Font License 1.1).
