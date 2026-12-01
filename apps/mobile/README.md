# LifeCache app

Expo (SDK 57) + React Native, Expo Router, NativeWind. The engine lives in `packages/engine`.

## Two ways to run it

**Expo Go**: quickest, no native build. Everything works except the on-device models
(text in screenshots, voice transcripts, Apple Intelligence answers) and SQLCipher
encryption, which need native code; the app says so where it matters.

```bash
pnpm start --go
```

**Development build**: the real app, with the native modules in `modules/`
(`lifecache-ocr`, `lifecache-ai`, `lifecache-android`).

```bash
pnpm ios        # builds, installs on the simulator and starts Metro
pnpm android    # the same for Android (needs the Android SDK)
```

After changing `app.json`, a config plugin or a native module, regenerate the native project
first: `npx expo prebuild --platform ios --clean`. If `pod install` fails with
`Unicode Normalization not appropriate for ASCII-8BIT`, run it with
`LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`.

## Android APK for testers

Two ways to build the installable `LifeCache.apk` (the install guide for testers is
[docs/install-android.md](../../docs/install-android.md)):

```bash
npx eas-cli build --platform android --profile preview   # Expo's cloud build; needs an Expo account
npx expo run:android --variant release                    # on this computer; needs the Android SDK
```

## Checks

```bash
pnpm typecheck
npx expo export --platform ios --platform android   # production bundles
```
