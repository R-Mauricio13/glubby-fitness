# Live testing on your phone (no APK builds)

Run the app in **Expo Go** from a dev server on your computer. Code changes show up on the phone in seconds.
When Claude pushes to the `live` branch, `scripts/live.mjs` pulls the change and the phone reloads on its own.

APK builds are only needed for a release to testers, or after adding a native library Expo Go doesn't include.

## One-time setup

**On your computer**
1. Install **Node.js 22 LTS** (22.13 or newer) from nodejs.org and **Git** from git-scm.com.
2. Open a terminal (PowerShell on Windows) and run:
   ```sh
   git clone https://github.com/R-Mauricio13/glubby-fitness
   cd glubby-fitness
   ```

**On your phone**
3. Install **Expo Go** from the Play Store.
   If Expo Go says the project needs a newer SDK (this app is on SDK 58), download the Android build for SDK 58
   from https://expo.dev/go and install that instead.

## Every time

```sh
cd glubby-fitness
node scripts/live.mjs --branch live
```

- The first run installs dependencies (a minute or two). Then a QR code appears.
- Phone and computer on the **same Wi-Fi**: open Expo Go → **Scan QR code**.
- Leave the terminal open. Each time Claude pushes to `live` you'll see `[live] Pulled new changes`, and the app
  reloads. If it doesn't, shake the phone → **Reload**.
- Stop with **Ctrl+C**.

## If it won't connect
- **Phone can't reach the computer** (different networks, or Wi-Fi that isolates devices, like many work, school
  or guest networks): run `node scripts/live.mjs --branch live --tunnel` instead. It's slower but works anywhere.
- **Windows asks to allow Node.js through the firewall**: allow it on private networks.
- **Stuck on an old version or a weird error**: Ctrl+C, then `node scripts/live.mjs --branch live --clear`.
- **"You have local edits"**: you changed files in the folder. Run `git stash` to set them aside.

## Good to know
- Expo Go runs a **development build of the JavaScript**, which is slower than the APK. To feel the real speed, run
  `node scripts/live.mjs --branch live --no-dev --minify` (changes still arrive, but red error screens are less detailed).
- Expo Go is a separate app from the Glubby Fitness APK, so it has **its own data**. Import your backup there
  too (Profile → Import) if you want your real history.
- Red error screens in Expo Go are useful: screenshot them and send them to Claude.
- Expo Go doesn't show the app icon, splash or release signing. Check those on a real APK before a release.
