// BotArena screens: Arena (live duel), Replay, Leaderboard, Compare, Developer.
import { playDuel, exportDuelLogJson, importDuelLogJson, START_CAPACITY } from "./engine.js";
import { ALL_BOTS, botByName } from "./bots.js";
import { runLeaderboard, compareVersions } from "./league.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const params = new URLSearchParams(location.search);

const state = {
  botA: params.get("a") || "Taktik",
  botB: params.get("b") || "Sprint",
  seed: params.get("seed") || "arena-42",
  step: 0, playing: false, timer: null,
  log: null,
};
function rebuild() {
  state.log = playDuel(botByName(state.botA), botByName(state.botB), state.seed);
  state.step = Math.min(state.step, 60);
}
rebuild();
if (params.get("shot") === "arena") state.step = 37;
if (params.get("shot") === "replay") state.step = 18;

function seedHashBar(log) {
  return `<div class="seedhash"><span class="k">SEED</span><span class="v">${esc(log.seed)}</span>
    <span class="k">DUEL LOG HASH</span><span class="v hash">#${log.hash}</span></div>`;
}
function botOptions(sel) {
  return ALL_BOTS.map((b) => `<option ${b.name === sel ? "selected" : ""}>${b.name}</option>`).join("");
}
function rowAt(log, step) { // step 0..60 across both legs
  if (step === 0) return null;
  return step <= 30 ? log.leg1[step - 1] : log.leg2[step - 31];
}
function totalsAt(log, step) {
  const r = rowAt(log, step);
  if (!r) return { x: 0, y: 0, capX: START_CAPACITY, capY: START_CAPACITY };
  if (r.leg === 1) return { x: r.scoreA, y: r.scoreB, capX: r.capA, capY: r.capB };
  const l1 = log.leg1[29];
  return { x: l1.scoreA + r.scoreB, y: l1.scoreB + r.scoreA, capX: r.capB, capY: r.capA };
}
function botCard(bot, score, cap, seat, isWinner) {
  const pct = Math.round((cap / START_CAPACITY) * 100);
  return `<div class="botcard ${isWinner ? "win" : ""}">
    <div class="botname" style="color:${bot.color}">${esc(bot.name)} ${isWinner ? "👑" : ""}</div>
    <div class="bottag">${esc(bot.tag)} · seat ${seat}</div>
    <div class="bigscore">${score}<span class="mut" style="font-size:22px"> pts</span></div>
    <div class="capbar"><i style="width:${pct}%;background:${bot.color}"></i></div>
    <div class="mut">capacity left <b style="color:var(--ink)">${cap} / ${START_CAPACITY}</b></div></div>`;
}
function orderTable(log, step, leg) {
  const rows = leg === 1 ? log.leg1 : log.leg2;
  const nameA = leg === 1 ? log.botX : log.botY, nameB = leg === 1 ? log.botY : log.botX;
  const cur = step - (leg === 1 ? 0 : 30);
  return `<h3>Leg ${leg} — seat A: ${esc(nameA)} · seat B: ${esc(nameB)}${leg === 2 ? " (seats swapped)" : ""}</h3>
  <table><tr><th>#</th><th>Units</th><th>Ceiling</th><th>Cost</th><th>${esc(nameA)} bid</th><th>${esc(nameB)} bid</th>
  <th>Winner</th><th>Profit</th><th>Score A–B</th></tr>
  ${rows.map((r) => `<tr class="${r.order === cur ? "cur" : r.order < cur ? "done" : ""}">
    <td>${r.order}</td><td>${r.units} 📦</td><td>${r.ceiling}</td><td>${r.cost}</td>
    <td>${r.bidA ?? "pass"}</td><td>${r.bidB ?? "pass"}</td>
    <td>${r.winner ? `<span class="pill" style="background:${botByName(r.winner === "A" ? nameA : nameB).color}">${esc(r.winner === "A" ? nameA : nameB)}</span>` : "—"}</td>
    <td>${r.winner ? "+" + r.profit : "0"}</td><td>${r.scoreA}–${r.scoreB}</td></tr>`).join("")}</table>`;
}
function whyText(log, step) {
  const r = rowAt(log, step);
  if (!r) return "Press ▶ Play or step forward — both bots bid in secret, lowest valid bid wins.";
  const nameA = r.leg === 1 ? log.botX : log.botY, nameB = r.leg === 1 ? log.botY : log.botX;
  const winnerName = r.winner === "A" ? nameA : r.winner === "B" ? nameB : null;
  return `Leg ${r.leg}, order ${r.order}: ${r.units} units, ceiling ${r.ceiling}, cost ${r.cost}. ` +
    `${nameA} bid ${r.bidA ?? "pass"}, ${nameB} bid ${r.bidB ?? "pass"} → ` +
    (winnerName ? `<b>${esc(winnerName)}</b> wins (${r.why}), profit +${r.profit}.` : `nobody wins — ${r.why}.`);
}

function renderArena() {
  const log = state.log, t = totalsAt(log, state.step);
  const r = rowAt(log, state.step);
  const finished = state.step >= 60;
  $("#screen-arena").innerHTML = `
    <div class="row">
      <label>Bot A <select id="selA">${botOptions(state.botA)}</select></label>
      <label>Bot B <select id="selB">${botOptions(state.botB)}</select></label>
      <label>Seed <input id="seedIn" value="${esc(state.seed)}" size="14"></label>
      <button class="btn primary" id="newDuel">↻ New duel</button>
      <span class="mut">${esc(botByName(state.botA).describe)}</span>
    </div>
    ${seedHashBar(log)}
    <div class="versus">
      ${botCard(botByName(log.botX), t.x, t.capX, state.step <= 30 ? "A" : "B", finished && log.winner === log.botX)}
      <div class="vs">VS<div class="mut" style="font-size:15px">${finished ? (log.winner === "draw" ? "DRAW" : esc(log.winner) + " WINS") : `step ${state.step}/60`}</div></div>
      ${botCard(botByName(log.botY), t.y, t.capY, state.step <= 30 ? "B" : "A", finished && log.winner === log.botY)}
    </div>
    <div class="ordernow">${r ? `📦 Order <b>${r.order}/30</b> · leg ${r.leg} · needs <b>${r.units} capacity</b> · ceiling <b>${r.ceiling} pts</b> · cost ${r.cost}` : "Ready — 30 orders, then seats swap and the same 30 orders replay."}</div>
    <div class="controls">
      <button class="btn" id="back">⏮ Back</button>
      <button class="btn primary" id="play">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
      <button class="btn" id="fwd">Step ⏭</button>
      <input type="range" id="scrub" min="0" max="60" value="${state.step}">
      <button class="btn" id="finish">⏩ Finish</button>
    </div>
    <div class="why">${whyText(log, state.step)}</div>
    <div class="grid2"><div class="card">${orderTable(log, state.step, 1)}</div>
    <div class="card">${orderTable(log, state.step, 2)}</div></div>`;
  $("#selA").onchange = (e) => { state.botA = e.target.value; state.step = 0; rebuild(); renderAll(); };
  $("#selB").onchange = (e) => { state.botB = e.target.value; state.step = 0; rebuild(); renderAll(); };
  $("#newDuel").onclick = () => { state.seed = $("#seedIn").value || "arena-42"; state.step = 0; rebuild(); renderAll(); };
  $("#back").onclick = () => { state.step = Math.max(0, state.step - 1); renderArena(); renderReplay(); };
  $("#fwd").onclick = () => { state.step = Math.min(60, state.step + 1); renderArena(); renderReplay(); };
  $("#finish").onclick = () => { state.step = 60; stopPlay(); renderArena(); renderReplay(); };
  $("#scrub").oninput = (e) => { state.step = +e.target.value; renderArena(); renderReplay(); };
  $("#play").onclick = () => (state.playing ? stopPlay() : startPlay());
}
function startPlay() {
  if (state.step >= 60) state.step = 0;
  state.playing = true;
  state.timer = setInterval(() => {
    state.step++;
    if (state.step >= 60) stopPlay();
    renderArena(); renderReplay();
  }, 650);
  renderArena();
}
function stopPlay() { state.playing = false; clearInterval(state.timer); }

function renderReplay() {
  const log = state.log;
  $("#screen-replay").innerHTML = `
    <h2>⏪ Replay — ${esc(log.botX)} vs ${esc(log.botY)}</h2>
    <p class="mut">Same seed + same bots = exactly the same duel log, every time. Step through any order and see why it was won or lost.</p>
    ${seedHashBar(log)}
    <div class="controls">
      <button class="btn" id="rBack">⏮ Back</button>
      <input type="range" id="rScrub" min="0" max="60" value="${state.step}">
      <button class="btn" id="rFwd">Step ⏭</button>
      <span class="mut">step ${state.step}/60 · final ${log.totalX}–${log.totalY} · ${log.winner === "draw" ? "draw" : esc(log.winner) + " wins"}</span>
    </div>
    <div class="why">${whyText(log, state.step)}</div>
    <div class="grid2"><div class="card">${orderTable(log, state.step, 1)}</div>
    <div class="card">${orderTable(log, state.step, 2)}</div></div>`;
  $("#rBack").onclick = () => { state.step = Math.max(0, state.step - 1); renderArena(); renderReplay(); };
  $("#rFwd").onclick = () => { state.step = Math.min(60, state.step + 1); renderArena(); renderReplay(); };
  $("#rScrub").oninput = (e) => { state.step = +e.target.value; renderArena(); renderReplay(); };
}

function renderBoard() {
  const { rows, duels } = runLeaderboard(ALL_BOTS, state.seed);
  $("#screen-board").innerHTML = `
    <h2>🏆 Leaderboard — round-robin league</h2>
    <p class="mut">All ${ALL_BOTS.length} built-in bots, every pair home &amp; away on seed <b>${esc(state.seed)}</b>
    (${duels.length} duels, seats swapped each duel). League points: 3 per win, 1 per draw.</p>
    <div class="card"><table>
    <tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>Diff</th></tr>
    ${rows.map((r, i) => `<tr><td>${i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}</td>
      <td><span class="pill" style="background:${r.color}">${esc(r.name)}</span></td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b class="gold" style="font-size:19px">${r.points}</b></td><td>${r.avgScore}</td>
      <td>${r.diff >= 0 ? "+" : ""}${r.diff}</td></tr>`).join("")}
    </table></div>
    <h3>Built-in bots</h3>
    <div class="grid2">${ALL_BOTS.map((b) => `<div class="card"><b style="color:${b.color};font-size:19px">${esc(b.name)}</b>
      <span class="mut">· ${esc(b.tag)}</span><br>${esc(b.describe)}</div>`).join("")}</div>`;
}

function renderCompare() {
  const opponents = [botByName("Sprint"), botByName("Marge"), botByName("Taktik")];
  const seeds = [`${state.seed}-c1`, `${state.seed}-c2`, `${state.seed}-c3`];
  const cmp = compareVersions(botByName("Diah v1"), botByName("Diah v2"), opponents, seeds);
  const changed = cmp.perOpponent.flatMap((p) => p.changedOrders.map((c) => ({ ...c, opponent: p.opponent })));
  $("#screen-compare").innerHTML = `
    <h2>🔀 Version comparison — Diah v1 vs Diah v2</h2>
    <p class="mut">Both versions face the same three opponents on the same seeds (${seeds.map(esc).join(", ")}).
    Only the bot changes; the orders are identical.</p>
    <div class="versus">
      <div class="botcard"><div class="botname" style="color:#7ee081">Diah v1</div>
        <div class="bottag">density gate 55%</div><div class="bigscore">${cmp.totalX}</div>
        <div class="mut">total pts vs 3 opponents × 3 seeds</div></div>
      <div class="vs">→<div class="delta ${cmp.delta >= 0 ? "teal" : ""}" style="${cmp.delta < 0 ? "color:var(--pink)" : ""}">${cmp.delta >= 0 ? "+" : ""}${cmp.delta}</div>
        <div class="mut" style="font-size:14px">v2 − v1</div></div>
      <div class="botcard win"><div class="botname" style="color:#4cc38a">Diah v2</div>
        <div class="bottag">density gate + endgame</div><div class="bigscore">${cmp.totalY}</div>
        <div class="mut">total pts vs 3 opponents × 3 seeds</div></div>
    </div>
    <div class="card"><table>
    <tr><th>Opponent</th><th>Diah v1</th><th>Diah v2</th><th>Delta</th><th>Orders changed</th></tr>
    ${cmp.perOpponent.map((p) => `<tr><td><span class="pill" style="background:${p.color}">${esc(p.opponent)}</span></td>
      <td>${p.scoreX}</td><td><b>${p.scoreY}</b></td><td>${p.scoreY - p.scoreX >= 0 ? "+" : ""}${p.scoreY - p.scoreX}</td>
      <td>${p.changedOrders.length}</td></tr>`).join("")}</table></div>
    <h3>Orders where the result changed (${changed.length})</h3>
    <div class="card"><table>
    <tr><th>Opponent</th><th>Seed</th><th>Leg/Order</th><th>Units</th><th>Ceiling</th><th>v1 bid → profit</th><th>v2 bid → profit</th></tr>
    ${changed.slice(0, 14).map((c) => `<tr><td>${esc(c.opponent)}</td><td>${esc(c.seed)}</td>
      <td>L${c.leg} #${c.order}</td><td>${c.units}</td><td>${c.ceiling}</td>
      <td>${c.xBid ?? "pass"} → ${c.xWon ? "+" + c.xProfit : "lost"}</td>
      <td><b>${c.yBid ?? "pass"} → ${c.yWon ? "+" + c.yProfit : "lost"}</b></td></tr>`).join("")}
    </table>${changed.length > 14 ? `<p class="mut">…and ${changed.length - 14} more changed orders in the full log.</p>` : ""}</div>`;
}

function renderDev() {
  $("#screen-dev").innerHTML = `
    <h2>🛠 Developer — write your own bot</h2>
    <div class="grid2">
    <div class="card"><h3>Bot interface</h3>
    <p>A bot is a JavaScript object with a <code>bid(visibleState)</code> function. It sees the order and its own
    state — never the opponent's hidden bid — and returns an integer bid or <code>null</code> to pass.</p>
    <pre>export const myBot = {
  name: "MyBot",
  bid(state) {
    // state: { seed, leg, orderIndex, ordersLeft,
    //   units, ceiling, cost, capacityLeft, score,
    //   opponentCapacityLeft, opponentScore }
    if (state.capacityLeft &lt; state.units) return null;
    const room = state.ceiling - state.cost;
    if (room &lt;= 0) return null;
    return state.cost + Math.ceil(room * 0.5);
  },
};</pre>
    <p class="mut">Add it to <code>ALL_BOTS</code> in <code>game/src/bots.js</code> and it appears in the Arena,
    the leaderboard league and version comparison. Keep it deterministic: derive any randomness from
    <code>state.seed</code> (see Zufall-fix), never <code>Math.random()</code>.</p></div>
    <div class="card"><h3>Duel log — JSON export / import</h3>
    <p class="mut">Current duel: ${esc(state.log.botX)} vs ${esc(state.log.botY)}, seed ${esc(state.log.seed)},
    hash #${state.log.hash}. Export it, share it, re-import it anywhere — the hash proves the log is untouched.</p>
    <div class="controls">
      <button class="btn primary" id="exportBtn">⬇ Export duel log JSON</button>
      <button class="btn" id="importBtn">⬆ Import &amp; verify</button>
    </div>
    <textarea id="logJson" spellcheck="false" placeholder="Exported duel log JSON appears here — or paste one and import it."></textarea>
    <p id="importMsg" class="mut"></p></div>
    </div>`;
  $("#exportBtn").onclick = () => { $("#logJson").value = exportDuelLogJson(state.log); };
  $("#importBtn").onclick = () => {
    try {
      const { log, hashMatches } = importDuelLogJson($("#logJson").value);
      $("#importMsg").innerHTML = hashMatches
        ? `✅ Verified: ${esc(log.botX)} vs ${esc(log.botY)}, seed ${esc(log.seed)}, hash #${log.hash} matches — final ${log.totalX}–${log.totalY}.`
        : `⚠ Hash mismatch: this log was edited after the duel.`;
      if (hashMatches) { state.log = log; state.step = 60; renderArena(); renderReplay(); }
    } catch (e) { $("#importMsg").textContent = "⚠ " + e.message; }
  };
}

function renderAll() { renderArena(); renderReplay(); renderBoard(); renderCompare(); renderDev(); }
renderAll();

const shot = params.get("shot");
if (shot) {
  const map = { arena: "arena", replay: "replay", board: "board", compare: "compare", dev: "dev" };
  showScreen(map[shot] || "arena");
}
function showScreen(name) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === "screen-" + name));
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.screen === name));
}
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => showScreen(b.dataset.screen)));
