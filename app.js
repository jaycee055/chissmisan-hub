"use strict";
(function () {
  /* ---------- Config ---------- */
  const SUPABASE_URL = "https://gnkhrthiciekyddawswk.supabase.co";
  const SUPABASE_KEY = "sb_publishable_FXPmn9SrOdnBWMbkmS9iBw_fOFVkhdB"; // publishable key: safe to ship in the browser
  // Set this to your deployed video server URL (https, no trailing slash) to turn video on.
  const VIDEO_SERVER_URL = "";
  const SOCKET_IO_CDN = "https://cdn.jsdelivr.net/npm/socket.io-client@4.8.1/dist/socket.io.min.js";
  // Add a TURN server here for networks where direct peer connections fail.
  const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];
  const HISTORY_LIMIT = 100;

  /* ---------- Helpers ---------- */
  const $ = (s) => document.querySelector(s);

  // Build DOM safely: text always goes through textContent, never innerHTML.
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    kids.flat().forEach((c) => e.append(c));
    return e;
  }

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: ignore */ } },
  };
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 3) | 8).toString(16);
    });
  }
  let guestId = store.get("chismisan_guest_id");
  if (!guestId) { guestId = uuid(); store.set("chismisan_guest_id", guestId); }

  const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  function toast(t) {
    const e = $("#toast");
    e.textContent = t;
    e.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => (e.hidden = true), 2800);
  }
  function setStatus(text, state) {
    $("#statusText").textContent = text;
    $("#status").className = "status" + (state ? " " + state : "");
  }
  function showBanner(t) {
    const b = $("#banner");
    b.textContent = t;
    b.hidden = !t;
  }

  /* ---------- Data ---------- */
  const HM = ["Allen Ansay", "Anthony Constantino", "Bela Arcal", "Daniela Stranner", "Eugene Reggio", "Gehlee Dangca", "Jeo Ong", "Lans Nagal", "Lexi Gonzales", "Lorelaine Sañosa", "Mikee Quintos", "Nathan Garcia", "Primo Alterado", "Race Matias", "Raheel Bhyria", "Ronnie Pasamba", "Shea Valerio", "Victoria Vargas", "Winwyn Marquez"];
  const NET = { "Allen Ansay": "Kapuso", "Anthony Constantino": "Kapuso", "Bela Arcal": "Kapuso", "Lans Nagal": "Kapuso", "Lexi Gonzales": "Kapuso", "Mikee Quintos": "Kapuso", "Raheel Bhyria": "Kapuso", "Ronnie Pasamba": "Kapuso", "Winwyn Marquez": "Kapuso", "Gehlee Dangca": "Kapamilya", "Jeo Ong": "Kapamilya", "Shea Valerio": "Kapamilya", "Primo Alterado": "Kapamilya", "Nathan Garcia": "Kapamilya", "Daniela Stranner": "Kapamilya", "Lorelaine Sañosa": "Kapamilya", "Eugene Reggio": "Kapamilya", "Victoria Vargas": "Kapamilya", "Race Matias": "Kapamilya" };
  const ROOMS = [{ id: "general", name: "General", general: true, i: 0 }].concat(
    HM.map((name, i) => ({ id: "h" + i, name, net: NET[name], i: i + 1 }))
  );

  /* ---------- State ---------- */
  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
  let me = "";
  let mode = "text";
  let filter = "all";
  let room = null;
  let channel = null;
  let joinToken = 0; // bumped on every join/leave so stale async work can bail out
  let seen = new Set(); // message ids already shown
  let muted = new Set(); // guest ids the user muted
  let present = []; // other people in the room
  let pending = []; // realtime messages that arrived before history finished
  let historyDone = false;
  let lastSent = 0;

  /* ---------- Home ---------- */
  function roomButton(r) {
    return h("button", { class: "room-btn" + (r.general ? " general" : ""), type: "button", onclick: () => join(r.id) },
      h("span", { class: "avatar a" + (r.i % 3), text: r.general ? "🌐" : initials(r.name) }),
      h("span", {},
        h("b", { text: r.general ? "General" : "Fans of " + r.name }),
        h("small", { class: "muted", text: r.general ? "No bias · meet everyone" : r.net + " · Fan room" })));
  }
  function renderRooms() {
    const q = $("#search").value.trim().toLowerCase();
    const list = ROOMS.filter((r) => r.general || (r.name.toLowerCase().includes(q) && (filter === "all" || r.net === filter)));
    $("#rooms").replaceChildren(...list.map(roomButton));
  }
  function setMode(m) {
    mode = m;
    $("#modeText").classList.toggle("on", m === "text");
    $("#modeVideo").classList.toggle("on", m === "video");
    $("#modeText").setAttribute("aria-pressed", String(m === "text"));
    $("#modeVideo").setAttribute("aria-pressed", String(m === "video"));
  }
  function setFilter(f) {
    filter = f;
    document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("on", b.dataset.filter === f));
    renderRooms();
  }

  /* ---------- Sheet ---------- */
  function openSheet(title, items) {
    $("#sheetBox").replaceChildren(
      h("b", { text: title }),
      ...items.map(([label, fn]) => h("button", { class: "item", type: "button", text: label, onclick: () => { closeSheet(); if (fn) fn(); } }))
    );
    $("#sheet").hidden = false;
  }
  function closeSheet() { $("#sheet").hidden = true; }

  /* ---------- Chat ---------- */
  function nearBottom() {
    const l = $("#log");
    return l.scrollHeight - l.scrollTop - l.clientHeight < 90;
  }
  function scrollDown() { const l = $("#log"); l.scrollTop = l.scrollHeight; }
  function sysMsg(...kids) {
    const stick = nearBottom();
    $("#log").append(h("div", { class: "sys" }, ...kids));
    if (stick) scrollDown();
  }
  function addMessage(m) {
    if (!m || !m.id || seen.has(m.id) || typeof m.body !== "string") return;
    seen.add(m.id);
    if (muted.has(m.guest_id)) return;
    const mine = m.guest_id === guestId;
    const el = h("div", { class: "msg " + (mine ? "me" : "them") });
    el.dataset.guest = m.guest_id || "";
    if (!mine) {
      el.append(h("button", { class: "nick", type: "button", text: String(m.nickname || "Guest"), onclick: () => openUserSheet(m.guest_id, m.nickname, m.body) }));
    }
    el.append(h("div", { text: m.body }));
    const stick = mine || nearBottom();
    $("#log").append(el);
    if (stick) scrollDown();
  }
  function openUserSheet(gid, name, body) {
    const label = String(name || "Guest");
    openSheet(label, [
      ["🚩 Report", () => reportUser(gid, label, body)],
      ["🔇 Mute", () => muteUser(gid, label)],
      ["Cancel", null],
    ]);
  }
  function muteUser(gid, name) {
    if (!gid) return;
    muted.add(gid);
    document.querySelectorAll("#log .msg").forEach((el) => { if (el.dataset.guest === gid) el.remove(); });
    toast(name + " muted.");
  }
  async function reportUser(gid, name, body) {
    if (!room || !sb) return;
    const { error } = await sb.from("room_reports").insert({
      room_id: room.id,
      reporter_guest_id: guestId,
      reported_nickname: String(name).slice(0, 40),
      reported_guest_id: gid || null,
      message_body: body ? String(body).slice(0, 300) : null,
      reason: "User report",
    });
    toast(error ? "Report could not be sent." : "Report submitted. Thank you.");
  }
  function syncPresence() {
    if (!channel) return;
    const ids = new Set();
    present = [];
    Object.values(channel.presenceState()).flat().forEach((p) => {
      if (!p || !p.guest_id || p.guest_id === guestId || ids.has(p.guest_id)) return;
      ids.add(p.guest_id);
      present.push({ id: p.guest_id, name: String(p.nickname || "Guest").slice(0, 14) });
    });
    $("#count").textContent = present.length + 1 + " online";
  }
  function openOnline() {
    const items = [[me + " (you)", null]].concat(present.map((p) => [p.name, () => openUserSheet(p.id, p.name, null)]));
    items.push(["Close", null]);
    openSheet("Online · " + (present.length + 1), items);
  }

  async function loadHistory(roomId, token) {
    // Newest 100, then flip so they read oldest to newest.
    const { data, error } = await sb.from("room_messages")
      .select("id,guest_id,nickname,body,created_at")
      .eq("room_id", roomId)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT);
    if (token !== joinToken) return;
    if (error) {
      sysMsg("Couldn't load earlier messages. New messages will still appear. ",
        h("button", { class: "nick", type: "button", text: "Retry", onclick: () => { loadHistory(roomId, token); } }));
    } else {
      (data || []).slice().reverse().forEach(addMessage);
    }
    historyDone = true;
    pending.forEach(addMessage);
    pending = [];
  }

  async function join(id) {
    if (!sb) return toast("Chat is unavailable. Check your connection and refresh.");
    const nick = $("#nick").value.trim().replace(/\s+/g, " ");
    if (!nick) return toast("Enter a nickname first.");
    if (!$("#age").checked) return toast("Please confirm you're 18 or older.");
    const r = ROOMS.find((x) => x.id === id);
    if (!r) return;

    const token = ++joinToken;
    await teardown();
    if (token !== joinToken) return;

    me = nick;
    store.set("chismisan_nick", nick);
    room = r;
    seen = new Set();
    muted = new Set();
    present = [];
    pending = [];
    historyDone = false;

    $("#home").hidden = true;
    $("#room").hidden = false;
    $("#roomTitle").textContent = r.general ? "🌐 General" : "Fans of " + r.name;
    $("#count").textContent = "Connecting…";
    $("#log").replaceChildren();
    setStatus("Connecting", "warn");
    sysMsg(h("h3", { text: "Welcome to " + (r.general ? "General" : "Fans of " + r.name) }),
      "Live guest room. Be respectful and never share personal information.");

    channel = sb.channel("room:" + r.id, { config: { presence: { key: guestId } } });
    channel
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: "room_id=eq." + r.id }, (p) => {
        if (token !== joinToken) return;
        if (historyDone) addMessage(p.new); else pending.push(p.new);
      })
      .on("presence", { event: "sync" }, () => { if (token === joinToken) syncPresence(); })
      .subscribe(async (status) => {
        if (token !== joinToken) return;
        if (status === "SUBSCRIBED") {
          try { await channel.track({ guest_id: guestId, nickname: me }); } catch (e) { /* presence is optional */ }
          setStatus("Online", "ok");
          syncPresence();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setStatus("Reconnecting…", "warn");
        } else if (status === "CLOSED") {
          setStatus("Offline", "warn");
        }
      });

    if (mode === "video") startVideo(r.id, token);
    await loadHistory(r.id, token);
    if (token === joinToken) $("#msg").focus({ preventScroll: true });
  }

  async function teardown() {
    leaveVideo();
    if (channel) {
      const ch = channel;
      channel = null;
      try { await ch.untrack(); } catch (e) { /* ignore */ }
      try { await sb.removeChannel(ch); } catch (e) { /* ignore */ }
    }
  }
  async function leaveRoom() {
    joinToken++;
    await teardown();
    room = null;
    closeSheet();
    $("#room").hidden = true;
    $("#home").hidden = false;
    setStatus("Ready");
  }

  async function send(e) {
    e.preventDefault();
    const input = $("#msg");
    const t = input.value.trim();
    const r = room;
    if (!t || !r || !sb) return;
    if (Date.now() - lastSent < 700) return toast("Slow down a little.");
    lastSent = Date.now();
    input.value = "";
    const { data, error } = await sb.from("room_messages")
      .insert({ room_id: r.id, guest_id: guestId, nickname: me, body: t })
      .select("id,guest_id,nickname,body,created_at")
      .single();
    if (error) {
      if (!input.value) input.value = t;
      toast("Couldn't send. Please try again.");
      return;
    }
    if (data && room === r) addMessage(data); // show it right away; dedupe covers the realtime copy
  }

  /* ---------- Video ---------- */
  let vSocket = null;
  let vStream = null;
  let micMuted = false;
  let camOff = false;
  const peers = new Map(); // socket id -> { pc, queue, chain, name }
  const names = new Map(); // socket id -> nickname

  function videoNote(t) { $("#videoNote").textContent = t; }
  function loadScript(src) {
    return new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => no(new Error("Couldn't load the video library."));
      document.head.appendChild(s);
    });
  }
  function tile(id, name, local) {
    let el = document.getElementById("v-" + id);
    if (!el) {
      const v = h("video", { autoplay: "", playsinline: "" });
      if (local) v.muted = true;
      el = h("div", { class: "vbox", id: "v-" + id }, v, h("span", { class: "vlabel" }));
      $("#videoGrid").append(el);
    }
    el.querySelector(".vlabel").textContent = name;
    return el.querySelector("video");
  }
  function createPeer(id, name, initiator) {
    let p = peers.get(id);
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    p = { pc, queue: [], chain: Promise.resolve(), name: name || names.get(id) || "Guest" };
    peers.set(id, p);
    if (vStream) vStream.getTracks().forEach((t) => pc.addTrack(t, vStream));
    pc.onicecandidate = (e) => {
      if (e.candidate && vSocket) vSocket.emit("video:signal", { to: id, signal: { candidate: e.candidate.toJSON() } });
    };
    pc.ontrack = (e) => { tile(id, p.name).srcObject = e.streams[0]; };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") videoNote(p.name + " couldn't connect. A TURN server may be needed.");
    };
    if (initiator) {
      p.chain = p.chain.then(async () => {
        await pc.setLocalDescription(await pc.createOffer());
        vSocket.emit("video:signal", { to: id, signal: pc.localDescription.toJSON() });
      }).catch((err) => console.warn("offer", err));
    }
    return p;
  }
  async function flushCandidates(p) {
    while (p.queue.length) await p.pc.addIceCandidate(p.queue.shift());
  }
  function handleSignal(d) {
    if (!d || !d.from || !d.signal) return;
    const p = createPeer(d.from, names.get(d.from), false);
    // Handle one signal at a time per peer so candidates can't overtake the offer.
    p.chain = p.chain.then(async () => {
      const s = d.signal;
      const pc = p.pc;
      if (s.type === "offer") {
        await pc.setRemoteDescription(s);
        await flushCandidates(p);
        await pc.setLocalDescription(await pc.createAnswer());
        vSocket.emit("video:signal", { to: d.from, signal: pc.localDescription.toJSON() });
      } else if (s.type === "answer") {
        await pc.setRemoteDescription(s);
        await flushCandidates(p);
      } else if (s.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(s.candidate);
        else p.queue.push(s.candidate);
      }
    }).catch((err) => console.warn("signal", err));
  }
  function removePeer(id) {
    const p = peers.get(id);
    if (p) { try { p.pc.close(); } catch (e) { /* ignore */ } peers.delete(id); }
    const el = document.getElementById("v-" + id);
    if (el) el.remove();
  }
  async function startVideo(roomId, token) {
    $("#video").hidden = false;
    $("#videoGrid").replaceChildren();
    if (!VIDEO_SERVER_URL) { videoNote("Video isn't set up yet. Text chat only."); return; }
    try {
      videoNote("Starting camera…");
      if (!window.io) await loadScript(SOCKET_IO_CDN);
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (token !== joinToken) { stream.getTracks().forEach((t) => t.stop()); return; }
      vStream = stream;
      micMuted = false; camOff = false;
      $("#vmic").textContent = "🎤 Mute";
      $("#vcam").textContent = "📷 Camera off";
      tile("self", me + " (you)", true).srcObject = stream;

      vSocket = window.io(VIDEO_SERVER_URL);
      vSocket.on("connect", () => { vSocket.emit("video:join", { roomId, nickname: me }); videoNote("Connected."); });
      vSocket.on("connect_error", () => videoNote("Can't reach the video server."));
      vSocket.on("disconnect", () => { [...peers.keys()].forEach(removePeer); });
      vSocket.on("video:peers", (list) => (list || []).forEach((p) => { names.set(p.id, p.nickname); createPeer(p.id, p.nickname, true); }));
      vSocket.on("video:peer-joined", (p) => { names.set(p.id, p.nickname); videoNote((p.nickname || "Guest") + " joined"); });
      vSocket.on("video:signal", handleSignal);
      vSocket.on("video:peer-left", (d) => { removePeer(d.id); names.delete(d.id); });
      vSocket.on("video:count", (d) => videoNote(d.count + " in video"));
      vSocket.on("video:full", () => { videoNote("This video room is full."); leaveVideo(); });
    } catch (err) {
      leaveVideo(true);
      videoNote(err && err.name === "NotAllowedError"
        ? "Camera or microphone permission was denied. You can still use text chat."
        : "Video error: " + (err && err.message ? err.message : "unknown"));
    }
  }
  function leaveVideo(keepNote) {
    if (vSocket) {
      try { vSocket.emit("video:leave"); vSocket.disconnect(); } catch (e) { /* ignore */ }
      vSocket = null;
    }
    [...peers.keys()].forEach(removePeer);
    names.clear();
    if (vStream) { vStream.getTracks().forEach((t) => t.stop()); vStream = null; }
    $("#videoGrid").replaceChildren();
    if (!keepNote) $("#video").hidden = true;
  }
  function toggleMic() {
    if (!vStream) return;
    micMuted = !micMuted;
    vStream.getAudioTracks().forEach((t) => (t.enabled = !micMuted));
    $("#vmic").textContent = micMuted ? "🔇 Unmute" : "🎤 Mute";
  }
  function toggleCam() {
    if (!vStream) return;
    camOff = !camOff;
    vStream.getVideoTracks().forEach((t) => (t.enabled = !camOff));
    $("#vcam").textContent = camOff ? "📷 Camera on" : "📷 Camera off";
  }

  /* ---------- Wire up ---------- */
  $("#logo").addEventListener("click", () => { if (room) leaveRoom(); });
  $("#leave").addEventListener("click", leaveRoom);
  $("#online").addEventListener("click", openOnline);
  $("#composer").addEventListener("submit", send);
  $("#modeText").addEventListener("click", () => setMode("text"));
  $("#modeVideo").addEventListener("click", () => setMode("video"));
  $("#search").addEventListener("input", renderRooms);
  document.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => setFilter(b.dataset.filter)));
  $("#vmic").addEventListener("click", toggleMic);
  $("#vcam").addEventListener("click", toggleCam);
  $("#vleave").addEventListener("click", () => leaveVideo());
  $("#sheet").addEventListener("click", (e) => { if (e.target === $("#sheet")) closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });
  window.addEventListener("pagehide", () => { leaveVideo(); });

  if (!VIDEO_SERVER_URL) {
    const vb = $("#modeVideo");
    vb.disabled = true;
    vb.textContent = "📹 Video (coming soon)";
  }
  if (!sb) showBanner("Couldn't load the chat library. Check your connection and refresh the page.");
  const savedNick = store.get("chismisan_nick");
  if (savedNick) $("#nick").value = savedNick.slice(0, 14);
  renderRooms();
})();
