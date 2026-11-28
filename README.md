# Chismisan Hub

A fan-made community where fans can pick a housemate's fan room (or the General room) and chat in groups. Optional group video runs peer-to-peer through a small signalling server.

> **Not official.** Chismisan Hub is an independent fan project. It is not affiliated with, endorsed by, or connected to Pinoy Big Brother, ABS-CBN, or any housemate.

## What's in this repo

| File | Purpose |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The website (no build step) |
| `supabase-setup.sql` | Database tables, security rules and cleanup job |
| `video-server/` | Optional Node.js signalling server for group video |

## Features

- Fan rooms for each housemate, plus a General room
- Live group chat with an online list
- Report and mute (mute is per person, for your own screen)
- Optional group video (mesh WebRTC, best for 4–6 people)
- Light and dark mode follows your device; works on phones and desktops

## Setup

### 1. Database (Supabase)

1. Create a Supabase project.
2. Open **SQL Editor**, paste all of `supabase-setup.sql` and run it. It is safe to re-run, and it upgrades older versions.
3. In `app.js`, set `SUPABASE_URL` and `SUPABASE_KEY` (the *publishable* key; never put a secret or `service_role` key in the website).
4. Optional: enable the `pg_cron` extension and run the `cron.schedule(...)` line at the bottom of the SQL file so messages older than 7 days are deleted automatically.

Reports are stored in the `room_reports` table. Guests can only add reports; you read them in the Supabase dashboard.

### 2. Website (GitHub Pages)

Push to GitHub, then **Settings → Pages**, and publish from the main branch root. Open the site and try the General room.

### 3. Video (optional)

Video is switched off until you set `VIDEO_SERVER_URL` in `app.js`.

1. Deploy `video-server/` to a Node host (Render, Railway, Fly.io…). Start command: `npm start`.
2. Set the environment variable `ALLOWED_ORIGIN` to your site, e.g. `https://yourname.github.io`. Optional: `MAX_PER_ROOM` (default 6).
3. Put the server's `https://…` URL (no trailing slash) in `VIDEO_SERVER_URL` and publish the site again.
4. For reliable connections on mobile data and strict networks, add a TURN server to `ICE_SERVERS` in `app.js`.

Notes: camera and microphone need HTTPS. Free hosts may sleep, so the first connection can be slow. In peer-to-peer video, participants' IP addresses are visible to each other.

## Safety notes

- The 18+ checkbox is a self-declaration, not real age verification. Think carefully before enabling video for strangers.
- The site stores a random guest id in the browser, the nickname, and chat messages. Add a short privacy notice that says so.
- Reports are only useful if someone reads them; check the table regularly.

## Technologies

HTML, CSS and JavaScript, [Supabase](https://supabase.com) (database + realtime), Socket.IO and WebRTC (video), GitHub Pages (hosting).

## Disclaimer

Chismisan Hub is an independent, fan-made project, created for fans who want to meet people and chat. It is not affiliated with or endorsed by Pinoy Big Brother, ABS-CBN, or any housemate.
