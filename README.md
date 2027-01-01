# Glubby Fitness

Offline-first strength training app: programs, workout logging, weigh-ins, friends and a feed.
Android as an APK, iPhone as a web app. Built with Expo (React Native) + SQLite, with Supabase for accounts and sync.

## Install on Android
Download the latest `glubby-fitness-*.apk` from **Releases**, open it on your Android phone and allow
"Install unknown apps" for your browser or files app when asked.

## Use on iPhone
1. Open **https://r-mauricio13.github.io/glubby-fitness/app/** in **Safari** (the steps below don't work in Chrome or other browsers).
2. Tap the **Share** button (the square with an arrow) at the bottom of the screen.
3. Scroll down and tap **Add to Home Screen**, then **Add**.
4. Open Glubby Fitness from its new icon on your Home Screen. It opens full screen like an app and works without a connection.

Good to know:
- Always open it from the Home Screen icon. The icon and a Safari tab keep separate data and separate sign-ins.
- Create an account (Profile → Create an account) so your workouts are backed up. Safari can clear a website's data if it isn't
  opened for about a week; the Home Screen app keeps its data, and an account keeps a copy either way.
- Updates arrive on their own: the app downloads a new version in the background and switches to it the next time you leave the app and come back.

## Develop
```sh
npm install
npx expo start          # dev server (development build needed for native modules)
npx tsc --noEmit        # type check
npx expo lint           # lint
npx expo export -p web  # browser build used for quick UI checks
```

## Build
GitHub Actions builds a signed release APK on every push to `main` (download it from the run's Artifacts).
Publish a release on GitHub (tag like `v0.1.0`) and the workflow attaches the APK to it. Signing uses these repository secrets:
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
Without them the build falls back to the debug key, and phones can't update in place between builds.
