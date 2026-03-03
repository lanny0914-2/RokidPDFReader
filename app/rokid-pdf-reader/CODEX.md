# CODEX Project Instructions

## Goal
Offline-first Rokid PDF reader APK for Android 12 / SDK 32 with controller-only navigation and PDF.js rendering.

## Device Constraints
- Target device: Rokid AI glasses.
- No DocumentsUI on device.
- Do **not** use SAF pickers (`ACTION_OPEN_DOCUMENT`, `ACTION_OPEN_DOCUMENT_TREE`).
- Browse from raw filesystem paths (`/storage/emulated/0`).
- Assume direct read access may work; handle read failures gracefully in status + console.
- Bottom of display is partially unreadable.
- App reserves a bottom dead-zone via CSS variable `--dead-zone-bottom`.
- Dead-zone is configured from `src/main.ts` using:
  - `SCREEN_DEAD_ZONE_PERCENT`

## Interaction Rules
- D-pad in menu focus: move selection and `Enter` activates.
- D-pad in PDF focus: scroll PDF area.
- Focus toggle (`Focus PDF` / `Focus Menu`) must remain reachable.
- Top controls can be hidden in PDF focus.
- Directory list is hidden after first successful PDF open (`.wrap.pdfLoaded`).

## Build / Deploy Commands
From repo root:

1. Build web assets
```powershell
npm run build
```

2. Sync Capacitor Android project
```powershell
npx cap sync android
```

3. Assemble debug APK (requires Java 11+, use Android Studio JBR)
```powershell
cd android
$env:JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'
$env:Path="$env:JAVA_HOME\bin;$env:Path"
.\gradlew assembleDebug
```

4. Deploy to Rokid device using ADB
```powershell
D:\ADB\platform-tools\adb.exe uninstall com.lanny.rokidpdfreader
D:\ADB\platform-tools\adb.exe install C:\Users\lanny\Projects\RokidPDFReader\app\rokid-pdf-reader\android\app\build\outputs\apk\debug\app-debug.apk
```

## Key Files
- App logic: `src/main.ts`
- UI styles: `src/style.css`
- Capacitor config: `capacitor.config.ts`
- Android app module: `android/app/build.gradle`
- Android manifest: `android/app/src/main/AndroidManifest.xml`

## Current UI Behavior Notes
- Directory browsing starts at `/storage/emulated/0`.
- Strong controller selection highlight uses `.selected` styles.
- PDF auto-page advance at top/bottom is implemented in `handlePdfVerticalScroll()`.
- List/menu buttons used by D-pad navigation are filtered to visible elements.
