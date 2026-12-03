# CEBU CABLE IPTV — TV Player & Real-Time Multicast Health Monitor

An ultra-responsive, high-performance Android TV IPTV Application & Real-Time Stream Health Monitor engineered for live multicast TV streaming, 9-channel real-time stream health prober matrix, native hardware decoding via LibVLC, and seamless 10-foot remote control navigation.

---

## 📺 Overview

**CEBU CABLE IPTV** is a native-performance IPTV TV Player & Real-Time Multicast Channel Health Monitor designed specifically for Smart TVs and Android TV set-top boxes. Built on React Native and Expo with a custom native Kotlin LibVLC module, it monitors 9 channels per page in a spacious 3x3 matrix in real time without rendering heavy video/audio surfaces in the matrix, detecting **ACTIVE**, **NO SIGNAL**, **NO VIDEO**, **FREEZING**, **AUDIO ONLY**, and **UNSTABLE** status automatically.

---

## ✨ Key Features

### 1. 📊 9-Channel Real-Time IPTV Multicast Health Monitor Matrix
- **9 Channels Monitored Per Page:** Displays a spacious 3 columns x 3 rows channel health matrix for clear engineering diagnostics.
- **Multicast UDP Stream Health Diagnostics:**
  - 🟢 **ACTIVE:** Multicast UDP packets are arriving and valid video frames are decoded.
  - 🔴 **NO SIGNAL:** No multicast UDP packets arriving on socket.
  - 🟠 **NO VIDEO:** Multicast packets arriving, but no valid video track detected.
  - 🧊 **FREEZING:** Video timestamps or frame progression stops for >3.5s.
  - 🎵 **AUDIO ONLY:** Audio track detected, but video stream is missing.
  - ⚠️ **UNSTABLE:** High packet loss, continuity errors, or stream jitter.
- **Header Statistics Counter:** Displays live active vs. issue counts e.g. `8 ACTIVE · 1 ISSUE DETECTED`.

### 2. 🎥 Full-Screen Stream Inspection Mode
- **Direct Full Screen:** Pressing **OK / Enter** on any focused 3x3 channel cell expands that stream to 100% true full screen with live video and audio playback.
- **Aspect Ratio Fit & Zoom Adjust:** Video automatically fits and zoom-adjusts to fill the entire TV screen edge-to-edge without horizontal black bars across both HD (16:9) and SD (4:3) streams.
- **Back Key Return:** Pressing **Back** on the remote instantly returns to the 9-channel Health Monitor Dashboard.

### 3. 🎮 Android TV Remote Control Integration
- **D-Pad Grid Navigation:** Arrow keys (Up, Down, Left, Right) navigate across the 3x3 cell grid with focus outlines (`#38BDF8`).
- **Channel Up / Channel Down & Page Keys:** Instantly switches pages in the monitor view (Page 1: CH 01–09, Page 2: CH 10–18, Page 3: CH 19–27 ... Page 10: CH 82–90).
- **Direct Number Key Input (`0-9`):** Type channel numbers directly on the remote to display an OSD search overlay (`CH XX`) and jump directly to that channel.
- **Auto-Update Trigger:** Long-pressing the OK/Play-Pause remote button for 1.5 seconds initiates an auto-update check.

### 4. ⚡ LibVLC Native Acceleration & Multicast Lock
- **Global Multicast Lock:** Native Android `WifiManager.MulticastLock` acquired continuously across all active streams to prevent socket drops over Wi-Fi/Ethernet.
- **MediaCodec Hardware Acceleration:** Configured with `--avcodec-hw=any` for smooth 60fps full-screen inspection decoding.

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
├── README.md                               # Project documentation
├── artifacts/
│   └── iptv-tv-player/
│       ├── app/
│       │   ├── _layout.tsx                 # Root layout & providers
│       │   └── index.tsx                   # Main 9-Channel IPTV Health Monitor & Full-Screen UI
│       ├── components/
│       │   └── PlayerSurface.tsx           # React Native wrapper for native player
│       ├── hooks/
│       │   └── useAppUpdate.ts             # Auto-update checker & downloader hook
│       ├── data/
│       │   └── channels.ts                 # 76+ channel IPTV M3U/UDP stream definitions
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
- **Footer Tagline:** `Developed and maintained by Paul David Caburnay © 2026 Made with dedication and passion v1.0.44`
