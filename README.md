# ⚡ BuzScan

QR-code phone buzzer game. Show the QR on your dashboard → everyone scans → giant red button on every phone → first to press wins. Winner's phone turns green "CONGRATS" (flashing) and plays a continuous buzzer + flashes its flashlight until you disable the torch from the admin UI. Everyone else keeps a red button showing their exact finish position (2nd, 3rd, …).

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

Open `http://localhost:3000/admin` — the admin key is `buzz-admin-2026` by default (override with env `ADMIN_KEY`).

## Deploy to Render

1. Push this repo to GitHub.
2. Render → New → Blueprint → pick the repo (`render.yaml` is included), **or** New → Web Service with:
   - Build: `npm install` · Start: `node server.js` · Plan: free
3. Add env var `ADMIN_KEY` = a secret you'll enter on `/admin`.
4. Open `https://<your-app>.onrender.com/admin`, enter the key, show the QR, play!

Free tier sleeps when idle — first visit may take ~30s to wake.

## Phone notes

- **Flashlight**: works on Android Chrome (rear camera torch). iOS Safari does not expose the flashlight to web pages — the button, buzzer and CONGRATS flash still work; a note is shown on the phone.
- **Vibration**: `navigator.vibrate` works on Android. iPhones don't support web vibration; the phone will still flash/sound.
- Sound starts automatically after the first tap (browsers require a gesture for audio).

## Env vars

| var | default | purpose |
|---|---|---|
| `PORT` | 3000 | http port (Render sets this) |
| `ADMIN_KEY` | `buzz-admin-2026` | password for `/admin` — **change it** |
