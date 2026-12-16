# ⚡ BuzScan

QR-code phone buzzer and audience light-show app. Show the buzzer QR on your dashboard and phones receive a ranked red button. With answering mode ON, the host's Correct marking determines the winner; with it OFF, the first buzzer wins and the host can advance to the next ranked participant. Winner effects depend on browser/hardware support. A separate dashboard tab and `/flash` QR control the optional audience light show.

## Pages

- `/` — player page (this is what the QR opens)
- `/admin` — your dashboard: QR code, live ranked leaderboard tiles, all controls
- `/api/qr` — QR PNG (used by admin page)

## Admin controls

- **Vibration**: type (none/short/long/double/pulse/SOS), intensity (ms), repeats
- **Sound**: none/beep/chime/alarm/ringtone + volume; test button
- **Torch ON/OFF** — kills the winner's flashlight instantly
- **RESET** — clears everyone (players auto-reload to the join screen)
- Leaderboard: tiles in press order — gold-flashing winner card first, every tile shows position, name, ID, press time

## Run locally

```bash
npm install
node server.js          # http://localhost:3000
```

Open `http://localhost:3000/admin`. The development defaults are username `admin` and password `admin123`; set process environment variables `ADMIN_USER` and `ADMIN_PASS` to unique credentials before public deployment.

## Deploy to Render

1. Push this repo to GitHub.
2. Render → New → Blueprint → pick the repo (`render.yaml` is included), **or** New → Web Service with:
   - Build: `npm install` · Start: `node server.js` · Plan: free
3. Set environment variables `ADMIN_USER` and `ADMIN_PASS` to your chosen dashboard credentials.
4. Open `https://<your-app>.onrender.com/admin`, log in, and show the appropriate buzzer or light-show QR.

Free tier sleeps when idle — first visit may take ~30s to wake.

## Phone notes

- **Flashlight**: works on Android Chrome (rear camera torch). iOS Safari does not expose the flashlight to web pages — the button, buzzer and CONGRATS flash still work; a note is shown on the phone.
- **Vibration**: `navigator.vibrate` works on Android. iPhones don't support web vibration; the phone will still flash/sound.
- Sound starts automatically after the first tap (browsers require a gesture for audio).

## Env vars


| var | default | purpose |
|---|---|---|
| `PORT` | 3000 | http port (Render sets this) |
| `ADMIN_USER` | `admin` | current dashboard username — override in production |
| `ADMIN_PASS` | `admin123` | current dashboard password — override in production |

## StrikeOne Flash Controller

The current dashboard has separate buzzer and flash-controller tabs. The flash tab generates an independent QR for `/flash`, where guests explicitly opt in to the light show. It supports shared-clock patterns, screen palettes and audience color groups, optional hardware torch, tap tempo, editable messages, a scheduled or quick countdown, fireworks, and blackout. The server broadcasts show changes, not frame-by-frame flashes. Torch support and synchronization depend on the browser, hardware, network, and a visible page; this is not professional lighting timecode. Screen intensity does not control physical torch brightness.

The flash controller is independent of buzzer rounds and Reset All. Use its own BLACKOUT button to stop it. Guests can leave, disable the torch, or select reduced motion; effects stop when the page detects disconnection or is hidden. Flashing remains unsuitable for some light-sensitive guests even with the pulse-rate cap. Camera access is requested only after the guest explicitly enables the torch; no camera media is uploaded by the flash page. Use HTTPS for real phones.

Show settings, like buzzer state, are in memory and disappear on restart. The previously generated `ebuzz_webpage_package_export` remains a separate snapshot and is not automatically updated with these new files.

Run the automated tests with `npm test` (install development dependencies with `npm ci` first). Tests cover the deterministic pattern engine, pulse spacing, countdown/fireworks, authorization and validation, late joins, audience presence, explicit opt-in, and buzzer isolation. Run `npm start` for local development.
