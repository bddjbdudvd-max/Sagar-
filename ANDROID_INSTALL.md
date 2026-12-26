# ZARA AI — Phone-Only Cloud Android APK Guide (OnePlus 9 5G, Android 14)

You do **not** need a PC, laptop, or Android Studio. This project includes a ready-to-run **GitHub Actions cloud APK build** (`.github/workflows/build-android-apk.yml`) that compiles the real Capacitor Android APK on GitHub's free cloud servers and publishes a **direct tap-to-download `.apk` file**.

---

## Step 1: Build the Real APK in the Cloud (100% from your OnePlus 9 5G)

1. First, tap the **Publish** button in AI Studio so your secure Gemini backend stays live online. Copy your published `https://...` URL (your Gemini API key stays safely on the server — never inside the APK).
2. Tap the **GitHub** button in AI Studio to push/sync this ZARA AI project to your GitHub account (create a free GitHub account in Chrome if you don't have one yet).
3. On your phone browser, open your new repository on **github.com**.
4. Tap the **Actions** tab → enable workflows if prompted → select **Build ZARA AI Android APK**.
5. Tap **Run workflow**, paste your published backend HTTPS URL (if different from the default), and tap **Run workflow**.
6. Wait about **4–7 minutes** while GitHub's cloud server compiles the real Capacitor Android APK (`./gradlew assembleDebug`).
7. When you see the **green checkmark**, go to your repository's **Releases** page → open **ZARA AI Android APK (Latest Cloud Build)** → tap **`ZARA-AI-Android14.apk`** to download the APK directly to your phone!

---

## Step 2: Install the APK on OnePlus 9 5G (Android 14 / OxygenOS 14)

1. Open your **Files** app (or Chrome **Downloads**) on your OnePlus 9 5G.
2. Tap **`ZARA-AI-Android14.apk`**.
3. If Android asks *"For your security, your phone isn't allowed to install unknown apps from this source"*:
   - Tap **Settings** → toggle **Allow from this source** ON for Chrome / Files.
4. Go back and tap **Install**.
   - If Google Play Protect shows a warning for a debug/sideloaded APK, tap **More details → Install anyway** (safe because you built it from your own repository).
5. Tap **Open** to launch **ZARA AI**!
6. When prompted inside ZARA AI, allow **Microphone** (voice commands & wake word) and **Camera** (optional, for flashlight torch and Photo AI).

---

## Alternative (Zero-Wait Install Right Now on Your Phone)

If you want to start using ZARA AI on your OnePlus 9 5G **immediately** while your cloud APK builds:
1. Open your published ZARA AI URL in **Google Chrome**.
2. Tap **Install on Android** inside the app (or Chrome **⋮ → Install app**).
3. ZARA AI launches full-screen from your home screen with all AI features, voice chat, Urdu/Hindi/English/Sindhi support, TTS, tasks, alarms, and device controls working right away.

---

## Important Security & Native Permission Notes
- **Never put `GEMINI_API_KEY` inside the APK.** The cloud workflow only embeds `VITE_API_BASE_URL` so the APK calls your hosted backend server over HTTPS.
- The included APK manifest automatically declares: `INTERNET`, `RECORD_AUDIO`, `CAMERA`, `WAKE_LOCK`, and `MODIFY_AUDIO_SETTINGS`.
- Optional deep system features (always-on screen-off wake word Foreground Service, reading notifications from *other* apps via `NotificationListenerService`, global system brightness via `WRITE_SETTINGS`, and Accessibility automation) require adding native Capacitor Java/Kotlin plugins and granting explicit permission in OxygenOS Settings.
