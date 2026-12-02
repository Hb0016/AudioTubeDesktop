# Audio Tube Desktop (Electron wrapper for YouTube Music)

Opens https://music.youtube.com in its own window. Closing the window hides it to the
system tray so the music keeps playing. Keyboard media keys (play/pause, next, previous)
work, and the tray menu has Play/Pause, Next, Previous and Quit.

## Run it
1. Install Node.js LTS from https://nodejs.org
2. Open a terminal in this folder and run:
       npm install
       npm start

## Make an installer (.exe on Windows, AppImage on Linux, .dmg on Mac)
       npm run dist
The result is in the "dist" folder.

## Notes
- Do not sign in to your Google account here (Google may block it, and background
  playback may go against YouTube's terms of service for your account).
- Tray / Next / Previous buttons click YouTube Music's own buttons and may stop working
  if the site changes its layout.
- A normal browser tab also keeps playing audio when you switch tabs or minimise on a
  computer; this app mainly adds the tray icon, media keys and a separate window.

## Other versions in this repo
- `android/` - Android app (APK is built by GitHub Actions: "Build Android APK").
- `extension/` - Chrome/Edge/Firefox extension with audio-only and keep-playing options.
