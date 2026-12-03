# CEBU CABLE IPTV — TV Player

An ultra-responsive, high-performance Android TV IPTV Application engineered for live multicast TV streaming, native hardware decoding via LibVLC, and seamless 10-foot remote control navigation.

---

## 📺 Overview

**CEBU CABLE IPTV** is a native-performance IPTV TV Player designed specifically for Smart TVs and Android TV set-top boxes. Built on React Native and Expo with a custom native Kotlin LibVLC module, it provides instant UDP/RTP multicast video streaming, automatic aspect ratio zoom fitting, EPG channel guide previewing, and direct D-Pad remote control interaction.

---

## ✨ Key Features

### 1. 🎥 True Full-Screen Playback Mode
- **Zero-Border Full-Screen Display:** Hides status bars, navigation bars, and display cutouts for immersive edge-to-edge video playback.
- **Aspect Ratio Fit & Zoom Adjust:** Video automatically fits and zoom-adjusts to fill 100% of the TV screen without horizontal black bars or distortion across both HD (16:9) and SD (4:3) streams.
- **Direct Switching Triggers:** Automatically enters Full-Screen Mode after pressing **OK** twice in the channel guide, typing a channel number, or pressing **Channel Up / Down**.

### 2. 📋 Interactive Channel Guide Mode (`guideOpen = true`)
- **Live Channel Preview Box:** Displays the active video stream cleanly scaled inside the preview frame alongside channel metadata.
- **76-Channel EPG List:** Fast D-Pad scrollable channel list with number indicators and selection highlights.

### 3. 🎮 Android TV Remote Control Integration
- **D-Pad & Navigation:** Full support for Arrow Up/Down, Left/Right, Enter/Center OK keys.
- **Direct Number Input Search (`0-9`):** Type channel numbers directly on the remote to display an OSD search overlay (`CH XX`) and tune automatically in 3 seconds or immediately upon pressing OK.
- **Channel Up / Channel Down:** Dedicated TV remote key handlers for quick channel stepping.
- **Auto-Update Trigger:** Long-pressing the OK/Play-Pause remote button for 1.5 seconds initiates an auto-update check.

### 4. ⚡ LibVLC Native Acceleration & Stability
- **MediaCodec Hardware Acceleration:** Configured with `--avcodec-hw=any` for smooth 60fps decoding.
- **Deinterlacing:** Hardware-assisted deinterlacing (`--deinterlace=1`, `--deinterlace-mode=blend`) eliminates interlace artifacts on SD 480i/576i and HD 1080i broadcast channels.
- **Multicast Wifi Lock:** Automatically acquires Android `WifiManager.MulticastLock` to ensure uninterrupted UDP multicast packet reception on TV local networks.
- **Dynamic Jitter Buffering:** Network & UDP caching configured to 800ms to eliminate stuttering during packet jitter.

### 5. 🔄 Automatic App Updater Engine
- Checks version status against the GitHub release configuration (`version.json`).
- Displays on-screen update banners and initiates direct APK downloads and installations.

---

## 🛠️ Architecture & Tech Stack

| Layer | Technology / Library |
| :--- | :--- |
| **Framework** | React Native 0.86 / Expo SDK 57 / Expo Router |
| **Native Module** | Custom Expo Native Kotlin Module (`IptvPlayer`) |
| **Media Player** | Native VideoLAN LibVLC (`org.videolan.libvlc`) |
| **Target System** | Android TV / Android 7.0+ (API 24 to 36) |
| **Language** | TypeScript (Frontend) & Kotlin (Native Module) |
| **Build System** | Gradle 8.x |

---

## 📁 Directory Layout

```
Android-TV-IPTV-Player/
├── version.json                            # Root version definition for auto-updater
├── artifacts/
│   └── iptv-tv-player/
│       ├── app/
│       │   ├── _layout.tsx                 # Root layout & providers
│       │   └── index.tsx                   # Main TV UI screen & remote event handler
│       ├── components/
│       │   └── PlayerSurface.tsx           # React Native wrapper for native player
│       ├── hooks/
│       │   └── useAppUpdate.ts             # Auto-update checker & downloader hook
│       ├── data/
│       │   └── channels.ts                 # 76-channel IPTV M3U/UDP stream definitions
│       ├── modules/
│       │   └── iptv-player/
│       │       └── android/src/main/java/  # Native Kotlin IptvPlayerView (LibVLC integration)
│       └── android/                        # Native Android TV build system & AndroidManifest
```

---

## 🚀 Building the Signed Release APK

To compile the production signed APK for deployment:

1. **Navigate to the Android build directory:**
   ```bash
   cd artifacts/iptv-tv-player/android
   ```

2. **Run the Gradle release assembly command:**
   ```bash
   unset ANDROID_PREFS_ROOT
   ./gradlew assembleRelease
   ```

3. **Output Location:**
   The compiled signed release APK will be saved at:
   ```
   artifacts/iptv-tv-player/android/app/build/outputs/apk/release/app-release.apk
   ```

---

## 👤 Developer & Maintainer

- **Developer:** Paul David Caburnay
- **Project:** CEBU CABLE IPTV
- **Footer Tagline:** `Developed and maintained by Paul David Caburnay © 2026 Made with dedication and passion v1.0.36`
