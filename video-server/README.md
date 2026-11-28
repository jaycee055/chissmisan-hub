# Chismisan Hub Video Signaling Server
This Node.js server provides Socket.IO signaling for browser WebRTC group calls. It does not host media; browsers send video/audio peer-to-peer (mesh). Keep rooms small (recommended 4-6 participants) and use a TURN service for networks where direct peer connections fail.

## Deploy
1. Deploy this folder to a Node.js host (Render, Railway, Fly.io, etc.).
2. Set the start command to `npm start`.
3. Copy the deployed HTTPS URL.
4. In `index.html`, set `VIDEO_SERVER_URL` to that URL (without trailing slash).
5. Redeploy the static Chismisan Hub page.

HTTPS is required for camera/microphone access. This server currently uses public STUN only; for reliability, add TURN credentials from a TURN provider and configure ICE servers in the frontend.

## Events
- `video:join` {roomId,nickname}
- `video:peers` list of existing peers
- `video:peer-joined` new peer
- `video:signal` relay WebRTC offer/answer/ICE
- `video:peer-left`
- `video:leave`
