// Denied - the 28 fighters. Each has a name and one unique power (used on a roll of 1, with an enemy
// within 6 squares). To rename a fighter or tweak a power, edit its line in ROSTER below.
//   n = name, m = move name, k = what the power does, d = description shown to players,
//   ai = how much the computer likes using it. The other fields are numbers for that power.
const ROSTER = {
  // ---- Fire ----
  "fire-0": { n: "Emeka", m: "Flame Lance", k: "shot", fx: "fire", d: "Burns the nearest enemy fighter up to 6 squares ahead. Walls block it.", ai: 60 },
  "fire-1": { n: "Tunde", m: "Inferno Ring", k: "ring", radius: 2, d: "A ring of fire burns every enemy fighter within 2 squares, in front or behind.", ai: 42 },
  "fire-2": { n: "Segun", m: "Blazing Rush", k: "dash", n6: 6, d: "Charges 6 squares forward like a move, capturing whatever he lands on.", ai: 22 },
  "fire-3": { n: "Adunni", m: "Sun Spear", k: "shot", fx: "fire", far: true, d: "Hurls sunfire at the farthest enemy fighter within 6 squares ahead.", ai: 58 },
  // ---- Water ----
  "water-0": { n: "Dayo", m: "Frost Lock", k: "freeze", turns: 2, d: "Freezes the nearest enemy fighter ahead (up to 6). It cannot move for 2 of its turns.", ai: 30 },
  "water-1": { n: "Ngozi", m: "Mist Veil", k: "shieldAv", turns: 3, d: "Wraps your Avatar in mist. He cannot be attacked or captured for two rounds.", ai: 12 },
  "water-2": { n: "Kunle", m: "Riptide", k: "swapFoe", d: "Swaps places with the nearest enemy fighter ahead (up to 6), pulling ahead of it.", ai: 24 },
  "water-3": { n: "Zainab", m: "Healing Rain", k: "shieldTeam", radius: 3, turns: 2, d: "Rain shields every piece of yours within 3 squares until the end of your next turn.", ai: 16 },
  // ---- Air ----
  "air-0": { n: "Obinna", m: "Gale Push", k: "push", n6: 5, d: "Pushes the nearest enemy up to 6 squares ahead back 5 squares.", ai: 32 },
  "air-1": { n: "Chidi", m: "Wind Rescue", k: "swapAv", d: "Swaps places with your Avatar if he is within 6 squares. Rescue him or rush him ahead.", ai: 14 },
  "air-2": { n: "Amara", m: "Cyclone", k: "pushAoe", radius: 3, n6: 3, d: "A cyclone throws every enemy within 3 squares back 3 squares.", ai: 30 },
  "air-3": { n: "Bayo", m: "Sky Leap", k: "blink", n6: 6, d: "Leaps 6 squares ahead over walls, traps and anyone in the way.", ai: 20 },
  // ---- Earth ----
  "earth-0": { n: "Ikenna", m: "Stone Guard", k: "wallBehind", turns: 3, d: "Raises a wall right behind him that stops every piece for 3 turns.", ai: 12 },
  "earth-1": { n: "Ifeoma", m: "Boulder Cage", k: "wallCage", turns: 3, d: "Drops a wall in front of the nearest enemy ahead. It cannot pass for 3 turns.", ai: 26 },
  "earth-2": { n: "Musa", m: "Earthquake", k: "freezeAoe", radius: 3, turns: 1, d: "The ground shakes. Every enemy fighter within 3 squares is frozen for 1 turn.", ai: 28 },
  "earth-3": { n: "Jide", m: "Stone Skin", k: "shieldSelf", turns: 3, d: "Hardens his body. He cannot be captured for two rounds.", ai: 9 },
  // ---- Metal ----
  "metal-0": { n: "Kelechi", m: "Magnet Trap", k: "trap", trap: "metal", d: "Places a metal trap ahead. The next enemy to land on it misses a turn.", ai: 16 },
  "metal-1": { n: "Yetunde", m: "Razor Trap", k: "trap", trap: "blade", d: "Places a blade trap ahead. The next enemy fighter to land on it is cut down.", ai: 26 },
  "metal-2": { n: "Aminu", m: "Meltdown", k: "cleanse", d: "Melts every enemy wall and trap within 6 squares.", ai: 14 },
  "metal-3": { n: "Sani", m: "Iron Grip", k: "stunOwner", d: "Grabs the nearest enemy fighter ahead (up to 6). Its owner misses a turn.", ai: 36 },
  // ---- Nature ----
  "nature-0": { n: "Nneka", m: "Rebirth Bloom", k: "revive", d: "Brings one of your captured fighters back to the board at once. No 6 needed.", ai: 40 },
  "nature-1": { n: "Uche", m: "Vine Snare", k: "trap", trap: "nature", d: "Places a vine trap ahead. The next enemy to land there is dragged back 3 squares.", ai: 16 },
  "nature-2": { n: "Adaeze", m: "Thorn Field", k: "trapDouble", trap: "nature", d: "Plants two vine traps ahead at once.", ai: 22 },
  "nature-3": { n: "Tobi", m: "Lifeline", k: "boostAv", n6: 3, d: "Vines lift your Avatar 3 squares forward.", ai: 16 },
  // ---- Lightning ----
  "lightning-0": { n: "Kayode", m: "Thunder Strike", k: "shot", fx: "bolt", ignoreWalls: true, d: "Strikes the nearest enemy fighter up to 6 squares ahead. Walls cannot stop it.", ai: 62 },
  "lightning-1": { n: "Ronke", m: "Flash Step", k: "flash", d: "Teleports to the nearest enemy fighter ahead (up to 6) and captures it.", ai: 60 },
  "lightning-2": { n: "Wale", m: "Overcharge", k: "extra", d: "Overloads with power. Take another roll right away.", ai: 30 },
  "lightning-3": { n: "Seun", m: "Chain Lightning", k: "chain", d: "Strikes the nearest enemy fighter ahead, then arcs to another within 3 squares of it.", ai: 66 },
};
// Some fighters also help defend the Avatar when he is attacked (this part is the same for the whole element).
const PASSIVE = {
  water: "Also saves the Avatar when he is attacked from within 3 squares (needs a 1 or 6 on the heal roll).",
  air: "Also guards the Avatar from within 3 squares by pushing the attacker back (needs a 1 or 6).",
  earth: "Also blocks attacks on the Avatar from within 3 squares (needs a 1 or 6).",
  nature: "Also heals the Avatar when he is attacked from within 3 squares (needs a 1 or 6).",
};

// ---------- the engine ----------
const rFace = (pc) => (pc && pc.i ? TFACE[pc.p][pc.i - 1] : null);
const rInfo = (pc) => { const f = rFace(pc); return f ? ROSTER[f] : null; };
const rHit = (o) => !(o.shield > 0);                                     // shielded pieces cannot be targeted
const rShieldedAt = (i, p) => pieces.some((o) => !o.dead && o.p !== p && o.pos === i && o.shield > 0);
function rAhead(pc, range, ignoreWalls) {                               // enemy pieces ahead, nearest first
  const out = [];
  for (let k = 1; k <= range; k++) {
    const i = sq(pc.pos + k);
    if (!ignoreWalls && wallAt(i)) break;
    foes(pc, i).forEach((o) => out.push(o));
  }
  return out;
}
function trapSpots(pc) {
  const out = [];
  for (let k = 1; k <= 3; k++) {
    const i = sq(pc.pos + k);
    if (wallAt(i)) break;
    if (!pieces.some((o) => !o.dead && o.pos === i) && !traps.some((x) => x.idx === i)) out.push(i);
  }
  return out;
}

// What the power would do right now, or null if it cannot be used.
function rPlan(pc, R) {
  const p = pc.pos, k = R.k, me = pc.p;
  const fighters = (l) => l.filter((o) => o.i && rHit(o));
  const near = (r) => pieces.filter((o) => !o.dead && o.p !== me && o.pos >= 0 && dist(o.pos, p) <= r);
  const av = pieces.find((o) => o.p === me && o.i === 0);
  switch (k) {
    case "shot": { const l = fighters(rAhead(pc, 6, R.ignoreWalls)); return l.length ? { t: R.far ? l[l.length - 1] : l[0] } : null; }
    case "ring": { const l = fighters(near(R.radius)); return l.length ? { l } : null; }
    case "dash": { const r = route(pc, R.n6); return r.some(wallAt) || rShieldedAt(r[r.length - 1], me) ? null : { r }; }
    case "revive": {
      const f = pieces.find((o) => o.p === me && o.i && o.down && !o.dead), s = ALL[me].start;
      return !f || wallAt(s) || rShieldedAt(s, me) ? null : { f, s };
    }
    case "freeze": { const l = fighters(rAhead(pc, 6)).filter((o) => !(o.frozen > 0)); return l.length ? { t: l[0] } : null; }
    case "freezeAoe": { const l = fighters(near(R.radius)).filter((o) => !(o.frozen > 0)); return l.length ? { l } : null; }
    case "shieldAv": return !av || av.pos < 0 || av.shield > 0 ? null : { t: av };
    case "shieldSelf": return pc.shield > 0 ? null : { t: pc };
    case "shieldTeam": {
      const l = pieces.filter((o) => !o.dead && o.p === me && o.pos >= 0 && dist(o.pos, p) <= R.radius && !(o.shield > 0));
      return l.length ? { l } : null;
    }
    case "push": { const l = rAhead(pc, 6); return l.length ? { t: l[0] } : null; }
    case "pushAoe": { const l = near(R.radius); return l.length ? { l } : null; }
    case "swapFoe": { const l = fighters(rAhead(pc, 6)); return l.length ? { t: l[0] } : null; }
    case "swapAv": return !av || av.pos < 0 || dist(av.pos, p) > 6 ? null : { t: av };
    case "blink": { const d = sq(p + R.n6); return wallAt(d) || rShieldedAt(d, me) ? null : { d }; }
    case "flash": { const l = fighters(rAhead(pc, 6, true)); return l.length ? { t: l[0] } : null; }
    case "extra": return {};
    case "wallBehind": { const s = wallSpot(pc); return s === null ? null : { s }; }
    case "wallCage": {
      const l = rAhead(pc, 6);
      if (!l.length) return null;
      const s = sq(l[0].pos + 1);
      return wallAt(s) || pieces.some((o) => !o.dead && o.pos === s) ? null : { t: l[0], s };
    }
    case "trap": case "trapDouble": { const l = trapSpots(pc); return l.length ? { l: k === "trapDouble" ? l.slice(0, 2) : l.slice(0, 1) } : null; }
    case "cleanse": {
      const w = walls.filter((x) => x.owner !== me && dist(x.idx, p) <= 6), t = traps.filter((x) => x.owner !== me && dist(x.idx, p) <= 6);
      return w.length || t.length ? { w, t } : null;
    }
    case "stunOwner": { const l = fighters(rAhead(pc, 6)).filter((o) => !(skips[o.p] > 0)); return l.length ? { t: l[0] } : null; }
    case "boostAv": {
      if (!av || av.pos < 0) return null;
      const r = route(av, R.n6);
      return r.some(wallAt) || rShieldedAt(r[r.length - 1], me) ? null : { t: av };
    }
    case "chain": {
      const l = fighters(rAhead(pc, 6));
      if (!l.length) return null;
      const t1 = l[0];
      const l2 = pieces.filter((o) => !o.dead && o.p !== me && o.i && o.pos >= 0 && o !== t1 && rHit(o) && dist(o.pos, t1.pos) <= 3)
        .sort((a, b) => dist(a.pos, t1.pos) - dist(b.pos, t1.pos));
      return { t1, t2: l2[0] || null };
    }
  }
  return null;
}
const rUsable = (pc, R) => !!rPlan(pc, R);

// Squares to highlight while the player decides.
function rRange(pc, R) {
  const p = pc.pos, k = R.k;
  const ahead = Array.from({ length: 6 }, (_, j) => sq(p + j + 1));
  const around = (r) => { const a = []; for (let d = -r; d <= r; d++) if (d) a.push(sq(p + d)); return a; };
  if (["shot", "freeze", "push", "swapFoe", "flash", "stunOwner", "chain", "wallCage"].includes(k)) return ahead;
  if (["ring", "freezeAoe", "pushAoe", "shieldTeam"].includes(k)) return around(R.radius);
  if (k === "dash") return route(pc, R.n6);
  const P = rPlan(pc, R);
  if (!P) return [];
  if (k === "blink") return [P.d];
  if (k === "revive" || k === "wallBehind") return [P.s];
  if (k === "trap" || k === "trapDouble") return P.l;
  if (k === "swapAv" || k === "shieldAv" || k === "boostAv") return [P.t.pos];
  if (k === "shieldSelf" || k === "extra") return [p];
  if (k === "cleanse") return [...P.w.map((w) => w.idx), ...P.t.map((t) => t.idx)];
  return [];
}

function rWhy(pc, R) {
  const k = R.k;
  if (["shot", "freeze", "swapFoe", "flash", "stunOwner", "chain"].includes(k)) return "no enemy fighter within 6 squares ahead.";
  if (k === "push") return "no enemy within 6 squares ahead.";
  if (k === "ring" || k === "freezeAoe") return "no enemy fighter within " + R.radius + " squares.";
  if (k === "pushAoe") return "no enemy within " + R.radius + " squares.";
  if (k === "shieldTeam") return "none of your pieces needs shielding nearby.";
  if (k === "dash" || k === "boostAv") return "a wall or shielded piece is in the way, or the Avatar is not on the board.";
  if (k === "revive") return "none of your fighters has been captured.";
  if (k === "shieldAv") return "your Avatar is not on the board or is already shielded.";
  if (k === "shieldSelf") return "he is already shielded.";
  if (k === "swapAv") return "your Avatar must be on the board within 6 squares.";
  if (k === "blink") return "the landing square is blocked.";
  if (k === "wallBehind") return "no free square behind him for a wall, or an enemy is right behind him.";
  if (k === "wallCage") return "no free square in front of an enemy ahead.";
  if (k === "trap" || k === "trapDouble") return "no free square within 3 ahead for a trap.";
  if (k === "cleanse") return "no enemy wall or trap within 6 squares.";
  return "that power can't be used right now.";
}

// Runs the power. Returns "ended" when the power already finished the turn itself.
async function rUse(pc, R) {
  const P = rPlan(pc, R), p = pc.pos, me = pc.p;
  if (!P) return;
  const X = (i) => PATH[i][0];
  switch (R.k) {
    case "shot": await (R.fx === "bolt" ? bolt : fireball)(p, P.t.pos); kill(P.t); break;
    case "ring":
      S("fire", X(p), X(p), 200);
      await Promise.all([ring(p, "#ff5a1f", 700, 130), sparks(p, "#ff7a1a", 10, 80)]);
      P.l.forEach(kill); break;
    case "dash": await movePiece(pc, R.n6); return "ended";
    case "revive": await healNature(P.s); await movePiece(P.f, 1); return "ended";
    case "freeze":
      S("water", X(P.t.pos), 800);
      await Promise.all([ring(P.t.pos, "#4fc3f7", 700, 110), sparks(P.t.pos, "#b3e5fc", 8, 60)]);
      P.t.frozen = R.turns; place(P.t); break;
    case "freezeAoe":
      S("raise", X(p));
      await Promise.all([debris(p), ring(p, "#b08a4a", 800, 150), ...P.l.map((o) => ring(o.pos, "#4fc3f7", 700, 90))]);
      P.l.forEach((o) => { o.frozen = R.turns; place(o); }); break;
    case "shieldAv": case "shieldSelf":
      await Promise.all([ring(P.t.pos, "#ffd54a", 700, 100), healWater(P.t.pos)]);
      P.t.shield = R.turns; place(P.t); break;
    case "shieldTeam":
      await healWater(p); P.l.forEach((o) => { o.shield = R.turns; place(o); }); break;
    case "push": await whirl(P.t.pos); await slideBack(P.t, R.n6); break;
    case "pushAoe": await whirl(p, 1000); await Promise.all(P.l.map((o) => slideBack(o, R.n6))); break;
    case "swapFoe": {
      const from = pc.pos, b = P.t.pos;
      await Promise.all([ring(from, "#4fc3f7", 500, 80), ring(b, "#4fc3f7", 500, 80)]);
      pc.pos = b; P.t.pos = from; place(pc); place(P.t); hop(pc); await wait(300);
      await landed(pc, from); return "ended";
    }
    case "swapAv": {
      const a = pc.pos, b = P.t.pos;
      S("whirl", X(a), 600);
      await Promise.all([ring(a, "#ffffff", 500, 80), ring(b, "#ffffff", 500, 80)]);
      pc.pos = b; P.t.pos = a; place(pc); place(P.t); hop(pc); await wait(300); break;
    }
    case "blink": {
      const from = pc.pos;
      await ring(from, "#cfe8ff", 400, 70);
      pc.pos = P.d; place(pc); hop(pc);
      await ring(P.d, "#cfe8ff", 400, 70);
      await landed(pc, from); return "ended";
    }
    case "flash": {
      const from = pc.pos;
      await bolt(p, P.t.pos);
      pc.pos = P.t.pos; place(pc); hop(pc);
      await landed(pc, from); return "ended";
    }
    case "extra":
      S("good");
      await Promise.all([ring(p, "#c084fc", 700, 110), sparks(p, "#e9d5ff", 8, 70)]);
      busy = false; phase = "roll"; hlG.innerHTML = ""; ui(); aiKick(); return "ended";
    case "wallBehind": case "wallCage": {
      const w = { idx: P.s, owner: cur(), left: R.turns, fresh: true };
      walls.push(w); await raise(w); break;
    }
    case "trap": case "trapDouble":
      for (const i of P.l) {
        const tr = { idx: i, owner: me, kind: R.trap };
        tr.g = await (R.trap === "nature" ? vinePlace(i) : metalTrap(i));
        if (R.trap === "blade") tr.g.querySelectorAll("rect").forEach((r) => r.setAttribute("fill", "#7f1d1d"));
        traps.push(tr);
      }
      break;
    case "cleanse":
      await Promise.all([ring(p, "#f97316", 700, 140), ...P.w.map((w) => crumble(w)), ...P.t.map((t) => ring(t.idx, "#f97316", 500, 80))]);
      P.t.forEach((t) => { try { t.g.remove(); } catch (e) {} });
      walls = walls.filter((w) => !P.w.includes(w)); traps = traps.filter((t) => !P.t.includes(t)); break;
    case "stunOwner":
      S("clang", X(P.t.pos));
      await Promise.all([ring(P.t.pos, "#cbd5e1", 500, 80), sparks(P.t.pos, "#cbd5e1", 6, 50)]);
      skips[P.t.p] = (skips[P.t.p] || 0) + 1;
      await say(ALL[P.t.p].name + " misses the next turn.", 900); break;
    case "boostAv": await healNature(P.t.pos); await movePiece(P.t, R.n6); return "ended";
    case "chain":
      await bolt(p, P.t1.pos); kill(P.t1);
      if (P.t2) { await bolt(P.t1.pos, P.t2.pos); kill(P.t2); }
      break;
  }
}
