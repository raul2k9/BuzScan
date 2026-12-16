# StrikeOne eBuzzer — Web Deployment Manual

## 1. What this package contains

This is a portable snapshot of StrikeOne eBuzzer for your own Node.js server and domain. GitHub and Render are not required.

```text
ebuzz_webpage_package_export/
  server.js
  package.json
  package-lock.json
  .env.example
  public/
    index.html
    admin.html
    player-text.js
  WEB_DEPLOY_MANUAL.md
```

The export includes the player buzzer, QR dashboard, answering ON/OFF button, ranked answering, editable Correct/Wrong markings, next-ranked winner, spotlight, temporary audio/video answers, the 93-field player-text editor, and the latest local flashlight-startup fix. Hardware flashlight operation still needs testing on real phones.

For this package only, both pages load Socket.IO from `/socket.io/socket.io.js`, served by this application. There is no browser dependency on the previous external Socket.IO CDN. The original project files outside this folder are unchanged by that packaging adjustment.

This is an independent copy. Future edits to the original project are NOT automatically copied here, and edits here do not update the original or the existing Render service.

## 2. Choose suitable hosting

A domain name alone does not run an application. You need hosting capable of running a continuously available Node.js process with Socket.IO/WebSockets.

Recommended setup:

- Ubuntu 24.04 LTS VPS or equivalent Linux server, with SSH and administrator access.
- A supported Node.js LTS runtime; Node.js 22 is a suitable baseline for this package.
- NPM to install the locked production dependencies.
- Nginx as the public reverse proxy.
- A domain/subdomain pointed at the VPS and an HTTPS certificate.
- Start with ONE application process. The game state is local to that process.

Do not upload only `public/` to a normal static, PHP-only, or WordPress document folder: the live buzzer requires `server.js`. Some hosting panels support Node.js, but you must confirm that persistent processes and WebSocket upgrades are supported. See section 14 for those hosts.

The local 1,000-client test did NOT establish a production capacity guarantee. Choose hosting using realistic tests of your deployed environment; do not assume a particular VPS size supports 1,000 users.

## 3. Pick your address and configure DNS

The examples use `buzz.yourdomain.example` as a placeholder. Replace it everywhere with YOUR real domain or subdomain. Replace `SERVER_IP`, `deploy`, and example paths with your own values.

A subdomain such as `buzz` is recommended if you already have a website. It keeps this application separate from the existing website.

1. Obtain your VPS public IPv4 address from your hosting provider.
2. In your domain's DNS manager, create an `A` record:
   - Name/host: `buzz`
   - Value: your VPS IPv4 address
3. If hosting the root domain instead, configure its `@` record appropriately. Do not overwrite records used by your existing website unless you intend to replace it.
4. Add an `AAAA` record only if the server's IPv6 connectivity is configured and working. A stale IPv6 record can break some phones and certificate issuance.
5. Allow DNS propagation and confirm the hostname resolves to your server.
6. Initially use DNS-only mode if your DNS provider also offers a proxy/CDN. Once the app works directly, enable a proxy only if it supports WebSockets and end-to-end HTTPS.

Example checks from your computer:

```bash
nslookup buzz.yourdomain.example
```

This package expects to run at a domain/subdomain ROOT, such as `https://buzz.yourdomain.example/`. Do not mount it at `/ebuzzer/` on an existing site without additional code/proxy changes: it uses root-relative `/admin`, `/api/`, `/player-text.js`, and `/socket.io/` routes.

## 4. Install the server prerequisites

SSH into the VPS using the account supplied by your provider:

```bash
ssh deploy@SERVER_IP
```

The `sudo` commands in this manual are for you to run on the VPS. The account must have the necessary administrator permissions.

On Ubuntu:

```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
```

Install Node.js 22 LTS system-wide using the official Node.js installation instructions or your provider's supported Node.js repository. Official download/install instructions: https://nodejs.org/en/download

Do not assume that Ubuntu's default `nodejs` package provides a currently supported Node.js release. Verify the actual runtime before continuing:

```bash
node --version
npm --version
command -v node
```

The service example below assumes `command -v node` prints `/usr/bin/node`. If your system-wide executable is elsewhere, use that actual absolute path in `ExecStart`. Avoid a runtime that only exists inside an interactive shell's NVM profile: systemd does not automatically load that profile, and the service user needs permission to traverse and execute the installed runtime.

Allow inbound TCP ports 80 and 443 in your provider's firewall/security group. Keep SSH access allowed. Do NOT expose port 3000 publicly; only Nginx should connect to it. If using a local firewall, preserve your current SSH access before enabling or changing it.

## 5. Upload the package without GitHub

From your Mac, run this after replacing the SSH account and address:

```bash
scp -r "/Users/rahulir/Desktop/Post_Mar2026/Coding2026/BuzScan/ebuzz_webpage_package_export" deploy@SERVER_IP:~/
```

SFTP is also fine. Upload the entire folder, including `public/`, `package-lock.json`, and `.env.example`.

Do not upload `.git`, the original project's `node_modules`, API credentials, or the original project's local environment files. Production dependencies must be installed on the target server.

## 6. Install production dependencies

On the VPS, as your normal deployment user:

```bash
cd ~/ebuzz_webpage_package_export
npm ci --omit=dev
node --check server.js
node --check public/player-text.js
```

`npm ci` uses the supplied lockfile. Do not replace it with an unbounded dependency upgrade during deployment.

The development-only Socket.IO test client is not needed to run the website. NPM requires internet access for this dependency installation, even though the browser pages use a self-hosted Socket.IO client.

## 7. Set a new host username and password

The server reads `PORT`, `ADMIN_USER`, and `ADMIN_PASS` from its PROCESS ENVIRONMENT.

IMPORTANT: `npm start` by itself does not load a `.env` file. For a manual Node.js 22 test, explicitly use `node --env-file=.env server.js`. The system service in section 9 loads a separate, protected environment file automatically.

To test manually on the VPS:

```bash
cp .env.example .env
chmod 600 .env
nano .env
```

Replace the example username and password. Do not use the example password or leave the variables unset. If unset, the source has insecure development fallbacks (`admin` / `admin123`). Do not reuse the old Render API key or any GitHub credential here; neither service is needed.

Start the manual test:

```bash
node --env-file=.env server.js
```

In a SECOND SSH terminal:

```bash
curl -I http://127.0.0.1:3000/
curl -I http://127.0.0.1:3000/admin
curl http://127.0.0.1:3000/api/player-text
```

The two pages should respond successfully, and the text endpoint should return JSON. When done, stop this manual process with Ctrl+C before starting the system service, otherwise port 3000 will already be occupied.

Never place `.env` inside `public/`. The Express app serves only `public/`, not the whole project folder.

## 8. Install the application under /opt

On a fresh VPS installation:

```bash
sudo useradd --system --user-group --home-dir /opt/strikeone-ebuzzer --shell /usr/sbin/nologin ebuzzer
sudo install -d -o root -g root -m 755 /opt/strikeone-ebuzzer
sudo cp -a server.js package.json package-lock.json public node_modules /opt/strikeone-ebuzzer/
sudo chown -R root:root /opt/strikeone-ebuzzer
sudo chmod -R u=rwX,go=rX /opt/strikeone-ebuzzer
```

If the `ebuzzer` account already exists, do not recreate it. The account runs the Node process without administrator privileges; application files are read-only to it. No writable upload directory is needed because this version keeps recordings in memory.

Create the protected service environment file:

```bash
sudo install -d -o root -g root -m 700 /etc/strikeone-ebuzzer
sudo install -o root -g root -m 600 /dev/null /etc/strikeone-ebuzzer/app.env
sudo nano /etc/strikeone-ebuzzer/app.env
```

Those `install` commands are intended for a NEW installation. If the environment file already exists, edit it instead of recreating it, which could overwrite your existing configuration.

Enter your REAL values, not these example values:

```ini
PORT=3000
ADMIN_USER=YOUR_HOST_USERNAME
ADMIN_PASS="REPLACE_WITH_A_LONG_UNIQUE_PASSWORD"
```

Systemd reads this file; do not add `export` before variable names. Do not include the sample `.env` file in the public directory or copy it into a publicly served document root.

## 9. Keep the application running with systemd

Create a service file:

```bash
sudo nano /etc/systemd/system/strikeone-ebuzzer.service
```

Paste the following. Adjust `ExecStart` if your actual system-wide Node path differs:

```ini
[Unit]
Description=StrikeOne eBuzzer
After=network.target

[Service]
Type=simple
User=ebuzzer
Group=ebuzzer
WorkingDirectory=/opt/strikeone-ebuzzer
Environment=NODE_ENV=production
EnvironmentFile=/etc/strikeone-ebuzzer/app.env
ExecStart=/usr/bin/node /opt/strikeone-ebuzzer/server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

Enable and start it:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now strikeone-ebuzzer
sudo systemctl status strikeone-ebuzzer --no-pager
curl -I http://127.0.0.1:3000/admin
```

Logs:

```bash
sudo journalctl -u strikeone-ebuzzer -n 100 --no-pager
sudo journalctl -u strikeone-ebuzzer -f
```

Run ONE service instance. Do not enable PM2 cluster mode, Node cluster workers, load balancing across multiple app instances, or multiple replicas: each would have separate participants, ranks, winners, recordings, and settings.

## 10. Connect your domain through Nginx

Create a NEW virtual-host file. Keep any existing website's configuration intact.

```bash
sudo nano /etc/nginx/sites-available/strikeone-ebuzzer
```

Replace `buzz.yourdomain.example` with your real hostname, then paste:

```nginx
server {
    listen 80;
    server_name buzz.yourdomain.example;

    client_max_body_size 8m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
        proxy_cache off;
        add_header Cache-Control "no-store" always;
    }
}
```

This proxies BOTH normal HTTP requests and Socket.IO/WebSocket upgrades, including `/socket.io/`. It also proxies `/admin` and `/api/`; do not serve just the HTML files from a separate document root.

Enable this NEW site, validate the configuration, and reload:

```bash
sudo ln -s /etc/nginx/sites-available/strikeone-ebuzzer /etc/nginx/sites-enabled/strikeone-ebuzzer
sudo nginx -t
sudo systemctl reload nginx
```

If that symlink already exists, skip creating it. Do not delete another site's virtual host. Resolve any duplicate `server_name` configuration before reloading.

At this stage, confirm ordinary HTTP reaches the app. Do not ask participants to log in or use recordings over unsecured public HTTP. Finish HTTPS first.

## 11. Enable HTTPS

Once DNS points to this server and inbound port 80 works:

```bash
sudo certbot --nginx -d buzz.yourdomain.example
```

Follow the certificate prompts and choose HTTPS redirection if offered. The resulting configuration should redirect HTTP to HTTPS. Verify it:

```bash
sudo nginx -t
curl -I http://buzz.yourdomain.example/
curl -I https://buzz.yourdomain.example/
curl -I https://buzz.yourdomain.example/admin
sudo certbot renew --dry-run
```

Confirm the HTTP request redirects to HTTPS. If your Certbot version did not add a redirect, configure HTTP-to-HTTPS redirection for this hostname before public use. Check your Certbot installation's renewal timer/service is enabled.

Final addresses:

- Players: `https://buzz.yourdomain.example/`
- Host dashboard: `https://buzz.yourdomain.example/admin`

HTTPS is required for camera and microphone APIs on ordinary public domains. A self-signed/untrusted certificate is not a substitute for a valid publicly trusted certificate on participant phones.

## 12. First-event checklist

1. Open the HTTPS admin address and log in using the environment-file credentials.
2. Confirm the QR code contains your NEW domain. It is generated from the address used to open the dashboard; no Render URL needs to be edited in the application.
3. Scan the QR from at least two real phones, preferably on the network participants will use.
4. With the buzzer locked, confirm presses are not accepted.
5. Arm the buzzer and confirm phones are ranked sequentially without duplicate ranks.
6. Answering ON: buzzing alone must not declare a winner. Mark the first answer Wrong, then the next Correct; confirm the correct participant wins. Edit the marking to verify correction behavior.
7. Answering OFF: the first buzzer should win immediately. Click Next ranked winner and check that celebration/spotlight move to the next rank.
8. Toggle Torch OFF/ON. Test physical flashlight on a compatible Android browser and check the screen fallback on unsupported phones. Browser permission prompts still require the participant's approval, and some browsers may block automatic prompts.
9. Enable audio/video only if needed. Test name saving, explicit recording, upload, inline host playback, download, and resubmission.
10. Test several messages under Player Text / Messages. Apply them and confirm connected phones change immediately. Export the final text JSON as a backup.
11. Refresh/reopen all participant pages after any software update to avoid cached older code.
12. Before a large event, load-test THIS server and assess the venue Wi-Fi. Simulated localhost results do not establish your deployed capacity.

Do not verify with a real event already in progress. Host settings and test actions affect everyone connected to that server instance.

## 13. What is temporary and what must be backed up

This package DOES NOT add a database or durable storage. A custom domain, VPS, systemd, and TLS do not change that.

The following are stored only in the Node process's memory:

- Participants and buzzer identities/ranks.
- Current session and completed session history.
- Answer statuses, winners, and spotlight selection.
- Audio/video recordings and response names.
- Player-text customizations and response/sound/vibration settings.

They disappear when the process stops, crashes, is restarted, the machine reboots, or you redeploy. Restart-on-failure improves availability but cannot recover lost game data. Reset All clears the game/session/media data; player-text customizations remain in memory until process restart.

Recording limits: 30 seconds, 5 MB per recording, 64 MB total temporary media. Download required recordings before restarting or resetting. Export text JSON before restart; after restart, import it under Player Text / Messages and click Apply. Reconfigure other switches as needed. Source-file backups do not contain recordings or live session history.

The current app has no session-results CSV export or durable event restore. Do not assume copying files will preserve a running event. Keep a separate manual record of results if necessary.

Authentication is the application's existing username/password implementation, not a new production authentication system. The current admin page remembers credentials in browser storage. Use HTTPS, unique credentials, and a trusted host device; clear site data on shared machines. Do not publish the environment file or enter credentials into a participant-facing screen.

## 14. If using cPanel/Plesk or another Node-capable hosting panel

Ask your provider to confirm ALL of the following before purchasing or uploading:

- A supported Node.js LTS version and a way to install locked NPM dependencies.
- A persistent Node process running `server.js`, not a static/PHP-only website.
- Persistent bidirectional Socket.IO/WebSocket connections, not just short HTTP requests.
- Environment variables `ADMIN_USER`, `ADMIN_PASS`, and the provider-assigned `PORT` passed to Node.
- HTTPS for the chosen domain and proxying of `/socket.io/`, `/api/`, and `/admin`.
- A single instance, appropriate memory limits, process uptime, and permission to run real-time workloads.

Typical panel procedure, if supported:

1. Create a Node application on a dedicated domain/subdomain ROOT.
2. Upload `server.js`, `package.json`, `package-lock.json`, and the full `public/` folder into the application directory, not a publicly downloadable source directory.
3. Set the startup file to `server.js`, or startup command to `node server.js`, according to the provider's instructions.
4. Add the username/password environment variables and use the provider's required port. Do not force port 3000 if the host assigns another value.
5. Use the panel terminal to run `npm ci --omit=dev` or ask the provider for its lockfile-based installation procedure.
6. Enable SSL and WebSocket proxying using the provider's supported controls.
7. Start/restart the app, then run the checklist in section 12.

Panel configuration differs by provider; there is no single universal cPanel setting that guarantees Socket.IO support. If the provider cannot meet these requirements, use a VPS. WordPress-only hosting, FTP-only static hosting, and ordinary serverless request handlers are not suitable substitutes for this single-process application.

## 15. Later updates without GitHub or Render

Schedule updates BETWEEN events. Every process restart clears the in-memory data described above.

1. Download any required recordings and export your custom text JSON.
2. Keep a backup of your previous application files and package lockfile OUTSIDE any public document root. Keep credentials protected separately.
3. Upload the updated application package into a separate staging directory.
4. In staging, run `npm ci --omit=dev` and syntax/smoke tests first. Do not copy development `node_modules` from another operating system.
5. Arrange a maintenance window and stop the service: `sudo systemctl stop strikeone-ebuzzer`.
6. Replace only the application source, `public/`, manifests, and installed production dependencies under `/opt/strikeone-ebuzzer`. Preserve `/etc/strikeone-ebuzzer/app.env`. Do not overlay only some files if the package removes or renames files; inspect the staged release and retain a rollback copy.
7. Keep ownership `root:root` with read/execute permissions for the service user as in section 8.
8. Start the service: `sudo systemctl start strikeone-ebuzzer`.
9. Check service logs and the HTTPS pages, then refresh browsers.
10. Import/apply the saved text JSON and restore other host settings manually.

A source rollback can restore code, but it cannot restore recordings, players, or sessions already lost on restart.

## 16. Troubleshooting

| Symptom | What to check |
|---|---|
| Nginx 502 Bad Gateway | `systemctl status strikeone-ebuzzer`, service logs, actual Node path, dependencies, environment file permissions, and whether port 3000 is listening. |
| Address already in use | Stop the manual test process before starting systemd. Do not run two copies on the same port. |
| Service fails immediately | Confirm the absolute Node path is usable by `ebuzzer`; `ProtectHome=true` intentionally blocks a Node runtime installed only under a personal home directory. |
| Page loads but stays disconnected | Check browser console/network, Socket.IO script response, WebSocket proxy upgrade headers, `/socket.io/` routing, TLS, and any CDN/WAF timeout rules. |
| QR opens the old service | Open the dashboard at the NEW HTTPS domain and reload. QR uses that origin. |
| Camera/microphone never appear | Confirm trusted HTTPS, browser/device API support, relevant response switches, saved name if required, correct answering turn, and explicit Record action. |
| Flashlight does not work | Verify Torch ON, camera permission, supported rear-camera torch, and current winner. iPhone/browser restrictions may mean screen fallback only. |
| Different users see different rounds | Verify exactly ONE backend process/instance. This code has no shared state for clustering. |
| Changes vanish after restart | Expected for in-memory state. Import/apply the text backup; session/recording recovery is not implemented. |
| Buttons/messages appear outdated | Refresh all browsers and clear any CDN HTML/script cache. Keep `/socket.io/` and `/api/` uncached. |
| Sluggish with many players | Local simulation received every press but took roughly 6.7–7.0 seconds for all 1,000-client rank results. The deployed server and network must be tested separately. |

## 17. Optional local check on your Mac before upload

From this exported folder:

```bash
npm ci --omit=dev
cp .env.example .env
chmod 600 .env
```

Edit `.env`, then:

```bash
node --env-file=.env server.js
```

Open `http://localhost:3000/admin` on the SAME Mac. Localhost is useful for host/browser checks, but a QR containing `localhost` does not point phones to your Mac: on a phone it means the phone itself. Use the final HTTPS domain for real phone testing, especially camera/microphone tests. Do not expose port 3000 directly as your public production deployment.
