# Chismisan Hub video signalling server

A small Node.js + Socket.IO server that helps browsers set up peer-to-peer WebRTC video calls. It never carries video or audio itself. Keep rooms small (the default limit is 6).

## Run locally

```
npm install
npm start
```

Open `http://localhost:3000/healthz` to check it is running.

## Deploy

1. Deploy this folder to a Node host (Render, Railway, Fly.io…) with start command `npm start`.
2. Set environment variables:
   - `ALLOWED_ORIGIN`: your site, e.g. `https://yourname.github.io` (comma-separate several). If unset, any site can connect.
   - `MAX_PER_ROOM`: people allowed in one video room (default `6`).
3. Copy the HTTPS URL into `VIDEO_SERVER_URL` in the site's `app.js`.

## Events

- `video:join` `{roomId, nickname}`: only `general` and `h0`–`h18` are accepted
- `video:peers`: people already in the room
- `video:peer-joined`, `video:peer-left`, `video:count`
- `video:signal` `{to, signal}`: relayed only to someone in the same room
- `video:full`: the room is at its limit
- `video:leave`
