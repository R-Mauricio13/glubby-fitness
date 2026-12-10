# Glubby Fitness

Offline-first strength training app: programs, workout logging, weigh-ins, and (soon) friends and a feed.
Android first (APK), iOS later. Built with Expo (React Native) + SQLite; Supabase sync arrives in phase 1b.

## Install the app
Download the latest `glubby-fitness-*.apk` from **Releases**, open it on your Android phone and allow
"Install unknown apps" for your browser or files app when asked.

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
