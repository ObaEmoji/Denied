// Denied - online rooms, synced play and voice chat. Loaded after game.js.
//
// How it stays in sync: every phone runs the whole game. The only things sent over the
// network are the player's choices (roll, move, power). All dice come from one shared seed,
// so every phone works out the same result. The server just passes messages around.
(function () {
  "use strict";

  let ws = null, room = null, leaving = false, reconBusy = false, rejoining = false;
  const SKEY = "denied_session";   // remembers the room so a reloaded page can rejoin
  const outbox = [];   // moves waiting to be sent while the connection is down
  const queue = [];    // moves from other players waiting for the animations to finish
  let ICE = [{ urls: ["stun:stun.l.google.com:19302"] }];
  fetch("/ice").then((r) => r.json()).then((j) => { if (j && j.iceServers) ICE = j.iceServers; }).catch(() => {});

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const shown = (id) => { const e = $(id); return e && e.style.display === "flex"; };

  function saveSession() { if (ONL) try { localStorage.setItem(SKEY, JSON.stringify({ code: ONL.code, token: ONL.token, t: Date.now() })); } catch (e) {} }
  function clearSession() { try { localStorage.removeItem(SKEY); } catch (e) {} }
  function readSession() {
    try { const s = JSON.parse(localStorage.getItem(SKEY) || "null"); if (s && s.code && s.token && Date.now() - s.t < 10 * 60 * 1000) return s; } catch (e) {}
    return null;
  }
  setInterval(() => { if (ONL) saveSession(); }, 20000);
  const hideRejoin = () => { $("rjn").style.display = "none"; };

  // ---------- connection ----------
  function openSocket() {
    return new Promise((resolve, reject) => {
      let s, opened = false;
      try { s = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws"); }
      catch (e) { return reject(e); }
      s.onopen = () => { opened = true; ws = s; resolve(s); };
      s.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } onMsg(m); };
      s.onclose = () => { if (ws === s) ws = null; if (!opened) reject(new Error("closed")); else dropped(); };
      s.onerror = () => {};
      setTimeout(() => { if (!opened) { try { s.close(); } catch (e) {} reject(new Error("timeout")); } }, 20000);
    });
  }
  function sendRaw(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
  function sendAct(d) {
    const s = JSON.stringify({ t: "act", d });
    if (ws && ws.readyState === 1 && !(ONL && ONL.recon)) ws.send(s); else outbox.push(s);
  }

  function dropped() {
    if (!ONL || leaving || ONL.recon) return;
    ONL.recon = true;
    ONL.reconSince = Date.now();
    banner("Connection lost. Reconnecting…", "#ff5a1f"); S("bad");
    tryRecon();
  }
  async function tryRecon() {
    if (!ONL || leaving || !ONL.recon || reconBusy) return;
    if (Date.now() - ONL.reconSince > 40000) { onlLeave(true, "You lost your connection for too long."); return; }
    reconBusy = true;
    try { await openSocket(); sendRaw({ t: "rejoin", code: ONL.code, token: ONL.token }); }
    catch (e) { setTimeout(tryRecon, 1500); }
    reconBusy = false;
  }

  // ---------- messages from the server ----------
  function onMsg(m) {
    switch (m.t) {
      case "joined":
        if (ONL && ONL.recon) {
          ONL.recon = false;
          while (outbox.length && ws && ws.readyState === 1) ws.send(outbox.shift());
          if (V.on) sendRaw({ t: "voice", on: true });
          banner("Reconnected", "#43a047"); S("good");
          return;
        }
        ONL = { code: m.code, slot: m.slot, token: m.token, name: PROG.name, host: false, el: null, seats: null,
                inGame: false, recon: false, saved: { n: sl.n, ai: sl.ai }, send: sendAct };
        sl.ai = false; sl.n = 4; sl.k = m.slot; sl.st = "a"; sl.focus = "fire";
        sl.teams = [0, 1, 2, 3].map(() => ({ av: null, bn: [] }));
        if (rejoining) { rejoining = false; ONL.fresh = true; }
        saveSession(); hideRejoin();
        $("onm").style.display = "none";
        showRoom();
        break;
      case "room": {
        const prev = room ? room.players.length : 0;
        room = m;
        if (ONL && prev && m.players.length > prev) S("join"); else if (ONL && prev && m.players.length < prev) S("leave");
        if (!ONL) return;
        ONL.host = m.host === ONL.slot;
        for (let i = 0; i < 4; i++) {
          if (i === ONL.slot) continue;
          const p = m.players.find((x) => x.slot === i);
          sl.teams[i] = p ? { av: p.av, bn: p.bn.slice() } : { av: null, bn: [] };
        }
        if (ONL.fresh) {   // after a reload, take my team back from the server
          const mine = m.players.find((x) => x.slot === ONL.slot);
          if (mine) sl.teams[ONL.slot] = { av: mine.av, bn: mine.bn.slice() };
          ONL.fresh = false;
        }
        if (ONL.inGame && !m.started && phase === "over") backToLobby();
        renderRoom();
        if (shown("sel")) renderSel();
        syncVoice();
        break;
      }
      case "start": if (m.replay) REPLAY = true; startOnline(m); break;
      case "emote": showEmote(m.from, m.e); break;
      case "replay":
        m.msgs.forEach((x) => queue.push(x.t === "act" ? Object.assign({}, x.d, { from: x.from }) : { a: "left", slot: x.slot, name: x.name }));
        replayPump(); break;
      case "act": queue.push(Object.assign({}, m.d, { from: m.from })); break;
      case "left": queue.push({ a: "left", slot: m.slot, name: m.name }); break;
      case "rtc": onRtc(m.from, m.d); break;
      case "err": onErr(m); break;
    }
  }
  function flash(t) {
    if (shown("onm")) $("onerr").textContent = t;
    else if (shown("room")) $("rerr").textContent = t;
    else if (shown("sel")) renderSel(t);
    else banner(t, "#ff5a1f");
  }
  function onErr(m) {
    if (m.code === "gone") {
      if (rejoining || !ONL) { rejoining = false; hideRejoin(); clearSession(); try { if (ws) ws.close(); } catch (e) {} ws = null; REPLAY = false; soon("Match ended", m.msg || "That room is gone."); return; }
      onlLeave(true, m.msg); return;
    }
    if (m.code === "pick" && ONL) {
      sl.teams[sl.k] = { av: null, bn: [] }; sl.st = "a";
      if (shown("sel")) renderSel(m.msg); else flash(m.msg);
      return;
    }
    flash(m.msg || "Something went wrong.");
  }

  // ---------- home, create and join ----------
  function openModal() {
    $("onn").value = PROG.name; $("onerr").textContent = "";
    $("oncreate").disabled = $("onjoin").disabled = false;
    $("onm").style.display = "flex";
  }
  function saveName() {
    const v = $("onn").value.trim().slice(0, 14);
    if (v && v !== PROG.name) { PROG.name = v; saveProg(); refreshProfile(); }
  }
  async function enter(msg) {
    saveName();
    $("onerr").textContent = "Connecting…";
    $("oncreate").disabled = $("onjoin").disabled = true;
    try {
      if (ws) { try { ws.close(); } catch (e) {} ws = null; }
      await openSocket();
      msg.name = PROG.name;
      sendRaw(msg);
      $("onerr").textContent = "";
    } catch (e) {
      $("onerr").textContent = "Could not connect. Check your internet and try again.";
    }
    $("oncreate").disabled = $("onjoin").disabled = false;
  }
  $("bonline").onclick = openModal;
  $("oncancel").onclick = () => { $("onm").style.display = "none"; };
  $("oncreate").onclick = () => enter({ t: "create" });
  $("onjoin").onclick = () => {
    const code = $("onc").value.trim().toUpperCase();
    if (code.length !== 4) { $("onerr").textContent = "Type the 4-letter room code."; return; }
    enter({ t: "join", code });
  };
  $("onc").oninput = () => { $("onc").value = $("onc").value.toUpperCase().replace(/[^A-Z]/g, ""); };

  // ---------- room screen ----------
  function showRoom() { go("room"); $("rerr").textContent = ""; renderRoom(); }
  function renderRoom() {
    if (!ONL || !room) return;
    $("rcode").textContent = room.code;
    $("rlist").innerHTML = [0, 1, 2, 3].map((i) => {
      const p = room.players.find((x) => x.slot === i);
      if (!p) return '<div class="rp empty"><b>' + (i + 1) + '</b><span class="rn">Waiting for a friend…</span></div>';
      const st = !p.online ? "Reconnecting…" : p.ready ? "Team ready" : p.av ? "Picking fighters…" : "Choosing a team…";
      return '<div class="rp' + (p.slot === ONL.slot ? " me" : "") + '"><i style="background:' + (p.av ? BCOL[p.av] : "#fff3") + '"></i><b>' + (i + 1) + '</b>' +
        '<span class="rn">' + esc(p.name) + (p.slot === room.host ? " 👑" : "") + (p.slot === ONL.slot ? " (you)" : "") + '</span>' +
        (room.teams && p.av ? '<span class="tt t' + ((p.av === "fire" || p.av === "air") ? 0 : 1) + '">Team ' + ((p.av === "fire" || p.av === "air") ? 1 : 2) + '</span>' : '') +
        '<em class="' + (p.ready && p.online ? "ok" : "") + '">' + st + '</em><u>' + (p.voice ? "🎤" : "") + '</u></div>';
    }).join("");
    const me = room.players.find((x) => x.slot === ONL.slot);
    $("rteam").textContent = me && me.ready ? "Change team" : "Choose team";
    const all = room.players.length >= (room.teams ? 4 : 2) && room.players.length <= 4 && room.players.every((p) => p.ready && p.online);
    $("rstart").style.display = ONL.host ? "" : "none";
    $("rstart").disabled = !all;
    $("rteams").style.display = ONL.host ? "" : "none";
    $("rteams").textContent = "2v2 mode: " + (room.teams ? "On" : "Off");
    $("rmsg").textContent = room.teams
      ? "2v2: Fire + Air play against Water + Earth. Pick your Avatar to pick your partner. It needs exactly 4 players." + (ONL.host ? "" : " The host starts the game.")
      : ONL.host
        ? (all ? "Everyone is ready. Start when you like." : "Share the code. You need 2 to 4 players, each with a team chosen.")
        : "Waiting for the host to start the game…";
    refreshVoiceUI();
  }
  $("rleave").onclick = () => showHome();
  $("rteam").onclick = () => {
    if (!ONL) return;
    sl.ai = false; sl.n = 4; sl.k = ONL.slot; sl.st = "a"; sl.focus = "fire";
    go("sel"); renderSel(); $("sel").scrollTop = 0;
  };
  $("rstart").onclick = () => sendRaw({ t: "start" });
  $("rteams").onclick = () => sendRaw({ t: "teams", on: !(room && room.teams) });
  $("rcopy").onclick = async () => {
    try { await navigator.clipboard.writeText(room.code); $("rerr").textContent = "Code copied."; }
    catch (e) { $("rerr").textContent = "Your code is " + room.code; }
  };
  $("rlink").onclick = async () => {
    const url = location.origin + "/?room=" + room.code, text = "Join my Denied game! Room code: " + room.code;
    if (navigator.share) { try { await navigator.share({ title: "Denied", text, url }); return; } catch (e) { return; } }
    try { await navigator.clipboard.writeText(text + " " + url); $("rerr").textContent = "Link copied."; }
    catch (e) { $("rerr").textContent = url; }
  };
  $("rvoice").onclick = () => { if (V.on) voiceOff(); else voiceOn(); };
  $("rmute").onclick = () => setMute(!V.muted);

  // ---------- team selection (reuses the normal selection screen) ----------
  window.onlSok = function () {
    const tm = sl.teams[sl.k];
    if (sl.st === "a") {
      if (!tm.av) return;
      sl.st = "b"; sl.focus = "fire-0";
      sendRaw({ t: "pick", av: tm.av, bn: [] });
      renderSel(); $("sel").scrollTop = 0; return;
    }
    if (tm.bn.length < 3) return;
    sendRaw({ t: "pick", av: tm.av, bn: tm.bn });
    showRoom();
  };
  window.onlSback = function () {
    if (sl.st === "b") {
      sl.st = "a";
      const tm = sl.teams[sl.k];
      if (tm.av) sendRaw({ t: "pick", av: tm.av, bn: [] });
      renderSel(); return;
    }
    // leaving without confirming: go back to what the server has for me
    const mine = room && room.players.find((x) => x.slot === ONL.slot);
    sl.teams[sl.k] = mine ? { av: mine.av, bn: mine.bn.slice() } : { av: null, bn: [] };
    showRoom();
  };

  // ---------- starting and playing ----------
  const mulberry32 = (a) => () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  window.onlName = function (el) {
    const s = ONL && ONL.seats && ONL.seats.find((x) => x.el === el);
    return s ? s.name : ALL[el].name;
  };
  function startOnline(m) {
    const me = m.seats.find((s) => s.slot === ONL.slot);
    if (!me) return;
    sl.teams = m.seats.map((s) => ({ av: s.av, bn: s.bn.slice() }));
    sl.ai = false; sl.n = m.seats.length;
    ONL.el = EI[me.av];
    ONL.seats = m.seats.map((s) => ({ slot: s.slot, name: s.name, el: EI[s.av] }));
    ONL.inGame = true; TEAMMODE = !!m.teams;
    rng = mulberry32(m.seed);
    queue.length = 0; remoteAct = false;
    $("again").textContent = "Back to lobby";
    startGame();
    ONL.seats.forEach((s) => { diceEls[s.el].wrap.querySelector("span").textContent = s.name + (TEAMMODE ? " · T" + (teamOf(s.el) + 1) : ""); });
    $("emob").style.display = ""; buildEmotes();
    refreshVoiceUI();
  }

  const pieceOf = (p, i) => pieces.find((o) => o.p === p && o.i === i);
  function showWin(l) {
    const el = l[0], inf = recordWin(el);
    $("wt").innerHTML = winLabel(l) + (TEAMMODE ? " win!" : " wins!") + (inf ? '<br><small style="font-size:14px;font-weight:600">' + inf + "</small>" : "");
    $("win").style.display = "flex"; phase = "over"; busy = false; ui();
    S(ally(el, ONL.el) ? "win" : "lose"); if (ally(el, ONL.el)) VB([60, 50, 60, 50, 260]);
  }
  function handleLeft(s) {
    s.left = true;
    pieces.filter((o) => o.p === s.el).forEach((o) => { o.dead = true; o.pos = -1; place(o); o.g.style.display = "none"; });
    diceEls[s.el].wrap.querySelector("span").textContent = s.name + " (left)";
    banner(s.name + " left the game", "#ff5a1f");
    if (phase === "over") { ui(); return; }
    const alive = players.filter((p) => !out(p));
    if (lastTeam(alive)) { showWin(alive); return; }
    if (cur() === s.el) endTurn(); else ui();
  }
  // Returns true when the move was handled, false if the game is not ready for it yet.
  function apply(m) {
    if (busy) return false;
    if (m.a === "left") {
      const s = ONL.seats.find((x) => x.slot === m.slot);
      if (s && !s.left) handleLeft(s);
      return true;
    }
    if (phase === "over") return true;
    const s = ONL.seats.find((x) => x.slot === m.from);
    if (!s) return true;
    if (cur() !== s.el) return false;
    remoteAct = true;
    try {
      if (m.a === "roll") {
        if (phase !== "roll") return false;
        rollDice(); return true;
      }
      if (m.a === "move" || m.a === "power") {
        if (phase !== "pick" && phase !== "menu") return false;
        const pc = pieceOf(m.p, m.i);
        if (!pc) return true;
        chosen = pc;
        if (m.a === "move") doMove(); else usePower(pc, m.t);
        return true;
      }
      return true;
    } finally { remoteAct = false; }
  }
  setInterval(() => {
    if (!ONL || !ONL.inGame || !ONL.seats) return;
    for (let n = 0; n < 6 && queue.length && apply(queue[0]); n++) queue.shift();
  }, 40);

  // After a reload the whole match is replayed at full speed (no animations or sound) to get back to where it was.
  function replayPump() {
    if (!ONL || !ONL.inGame || !ONL.seats) { REPLAY = false; return; }
    if (queue.length && apply(queue[0])) queue.shift();
    if (queue.length || busy) { setTimeout(replayPump, 0); return; }
    REPLAY = false; ui(); refreshVoiceUI(); banner("Back in the game", "#43a047");
  }

  function backToLobby() {
    if (!ONL) return;
    ONL.inGame = false; TEAMMODE = false; $("win").style.display = "none"; $("emob").style.display = "none";
    $("again").textContent = "Play again";
    showRoom();
  }
  window.onlBack = function () { sendRaw({ t: "back" }); backToLobby(); };

  window.onlLeave = function (force, msg) {
    if (!ONL) return true;
    if (!force && ONL.inGame && phase !== "over" && !confirm("Leave this game? You will be out of the match.")) return false;
    leaving = true; clearSession();
    sendRaw({ t: "leave" });
    voiceOff(true);
    try { if (ws) ws.close(); } catch (e) {}
    ws = null; room = null; queue.length = 0; outbox.length = 0; reconBusy = false;
    const sv = ONL.saved;
    ONL = null; rng = Math.random; remoteAct = false; TEAMMODE = false; $("emob").style.display = "none"; $("emot").style.display = "none";
    sl.ai = sv.ai; sl.n = sv.n;
    $("again").textContent = "Play again"; $("chg").textContent = "Change teams";
    $("win").style.display = "none";
    leaving = false;
    if (force) { showHome(); if (msg) soon("Disconnected", msg); }
    return true;
  };

  // ---------- voice chat (WebRTC, one connection per pair of players) ----------
  // For each pair, the player in the lower seat makes the offer, so both never offer at once.
  const V = { on: false, muted: false, stream: null, peers: {} };

  async function voiceOn() {
    if (V.on || !ONL) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) {
      flash("Voice chat needs a newer browser and a secure (https) page."); return;
    }
    try {
      V.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    } catch (e) {
      flash("Microphone blocked. Allow the mic for this site in your browser settings, then try again."); return;
    }
    V.on = true; V.muted = false; S("good");
    sendRaw({ t: "voice", on: true });
    refreshVoiceUI();
    syncVoice();
  }
  function voiceOff(silent) {
    Object.keys(V.peers).forEach(closePeer);
    if (V.stream) { V.stream.getTracks().forEach((t) => t.stop()); V.stream = null; }
    const was = V.on;
    V.on = false; V.muted = false;
    if (was && !silent) sendRaw({ t: "voice", on: false });
    refreshVoiceUI();
  }
  function setMute(m) {
    V.muted = m;
    if (V.stream) V.stream.getAudioTracks().forEach((t) => { t.enabled = !m; });
    refreshVoiceUI();
  }
  window.onlVoiceBtn = function () { if (!V.on) voiceOn(); else setMute(!V.muted); };
  function refreshVoiceUI() {
    $("rvoice").textContent = V.on ? "Leave voice" : "🎤 Join voice";
    $("rmute").style.display = V.on ? "" : "none";
    $("rmute").textContent = V.muted ? "🔇 Unmute" : "Mute";
    if (ONL && ONL.inGame) $("chg").textContent = !V.on ? "🎤 Join voice" : V.muted ? "🔇 Unmute" : "🎤 Mute";
  }
  function syncVoice() {
    if (!ONL || !room) return;
    Object.keys(V.peers).forEach((s) => {
      const p = room.players.find((x) => x.slot === +s);
      if (!V.on || !p || !p.voice) closePeer(s);
    });
    if (!V.on) return;
    room.players.forEach((p) => {
      if (p.slot !== ONL.slot && p.voice && p.online && !V.peers[p.slot] && ONL.slot < p.slot) offer(p.slot);
    });
  }
  function makePeer(slot) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const peer = { pc, audio: null, ice: [], ready: false };
    V.stream.getTracks().forEach((t) => pc.addTrack(t, V.stream));
    pc.onicecandidate = (e) => { if (e.candidate) sendRaw({ t: "rtc", to: slot, d: { ice: e.candidate } }); };
    pc.ontrack = (e) => {
      if (!peer.audio) {
        const a = document.createElement("audio");
        a.autoplay = true; a.setAttribute("playsinline", ""); a.style.display = "none";
        document.body.appendChild(a); peer.audio = a;
      }
      peer.audio.srcObject = e.streams[0] || new MediaStream([e.track]);
      const pr = peer.audio.play(); if (pr && pr.catch) pr.catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (V.peers[slot] === peer && (pc.connectionState === "failed" || pc.connectionState === "closed")) {
        closePeer(slot); setTimeout(syncVoice, 2000);
      }
    };
    V.peers[slot] = peer;
    return peer;
  }
  function closePeer(slot) {
    const p = V.peers[slot];
    if (!p) return;
    delete V.peers[slot];
    try { p.pc.onconnectionstatechange = null; p.pc.close(); } catch (e) {}
    if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
  }
  async function offer(slot) {
    const peer = makePeer(slot);
    try {
      const o = await peer.pc.createOffer();
      await peer.pc.setLocalDescription(o);
      sendRaw({ t: "rtc", to: slot, d: { sdp: peer.pc.localDescription } });
    } catch (e) { closePeer(slot); }
  }
  async function flushIce(peer) {
    peer.ready = true;
    for (const c of peer.ice.splice(0)) { try { await peer.pc.addIceCandidate(c); } catch (e) {} }
  }
  async function onRtc(from, d) {
    if (!V.on || !ONL || !d) return;
    try {
      if (d.sdp && d.sdp.type === "offer") {
        closePeer(from);
        const peer = makePeer(from);
        await peer.pc.setRemoteDescription(d.sdp);
        await flushIce(peer);
        const a = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(a);
        sendRaw({ t: "rtc", to: from, d: { sdp: peer.pc.localDescription } });
      } else if (d.sdp && d.sdp.type === "answer") {
        const peer = V.peers[from];
        if (!peer) return;
        await peer.pc.setRemoteDescription(d.sdp);
        await flushIce(peer);
      } else if (d.ice) {
        const peer = V.peers[from];
        if (!peer) return;
        if (peer.ready) { try { await peer.pc.addIceCandidate(d.ice); } catch (e) {} } else peer.ice.push(d.ice);
      }
    } catch (e) { closePeer(from); }
  }

  // ---------- quick reactions ----------
  const EMOTES = [["gg", "GG"], ["laugh", "😂"], ["shock", "😱"], ["fire", "🔥"], ["clap", "👏"], ["cry", "😭"], ["king", "👑"], ["angry", "😡"]];
  let lastEmote = 0;
  function buildEmotes() { $("emot").innerHTML = EMOTES.map(([id, t]) => '<button class="b" data-e="' + id + '">' + t + "</button>").join(""); }
  function showEmote(slot, id) {
    const s = ONL && ONL.seats && ONL.seats.find((x) => x.slot === slot), em = EMOTES.find((x) => x[0] === id);
    if (!s || !em || !diceEls[s.el]) return;
    const w = diceEls[s.el].wrap;
    w.querySelectorAll(".emo").forEach((e) => e.remove());
    const d = document.createElement("div");
    d.className = "emo" + (em[0] === "gg" ? " txt" : "");
    d.textContent = em[1]; w.appendChild(d);
    setTimeout(() => d.remove(), 2600);
    S("emote");
  }
  $("emob").onclick = (ev) => { ev.stopPropagation(); const t = $("emot"); t.style.display = t.style.display === "grid" ? "none" : "grid"; };
  $("emot").onclick = (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    ev.stopPropagation();
    if (Date.now() - lastEmote < 800 || !ONL) return;
    lastEmote = Date.now();
    sendRaw({ t: "emote", e: b.dataset.e });
    showEmote(ONL.slot, b.dataset.e);
    $("emot").style.display = "none";
  };
  document.addEventListener("click", () => { $("emot").style.display = "none"; });

  // small read-only view used by automated tests
  window.onlDebug = () => ({ slot: ONL && ONL.slot, queue: queue.length, voice: V.on,
    peers: Object.keys(V.peers).map((k) => V.peers[k].pc.connectionState) });

  // A reloaded page (or one reopened soon after) rejoins the room it was in.
  async function rejoinNow(sess) {
    rejoining = true; $("rjt").textContent = "Reconnecting to your match…"; $("rjn").style.display = "flex";
    try {
      await openSocket();
      sendRaw({ t: "rejoin", code: sess.code, token: sess.token, fresh: true });
      setTimeout(() => { if (rejoining) { rejoining = false; hideRejoin(); try { if (ws) ws.close(); } catch (e) {} soon("Could not rejoin", "The room did not answer. Reload the page to try again."); } }, 15000);
    } catch (e) {
      rejoining = false; hideRejoin(); soon("Could not rejoin", "Check your connection, then reload the page to try again.");
    }
  }
  $("rjc").onclick = () => { rejoining = false; hideRejoin(); clearSession(); try { if (ws) ws.close(); } catch (e) {} ws = null; };

  // Opening a shared link like /?room=ABCD pre-fills the join box.
  const link = new URLSearchParams(location.search).get("room");
  const sess = readSession();
  if (sess && !link) rejoinNow(sess);
  if (link) { $("onc").value = link.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); openModal(); }
})();
