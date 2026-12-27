// BotArena duel engine — deterministic sealed-bid delivery orders.
// Rules: 30 orders, each needs 1-5 capacity, ceiling 8-28 points.
// Each bot starts a leg with 24 capacity. Cost is 3 points per unit.
// A bid is valid only above cost, at or below the ceiling, with capacity left.
// Lowest valid bid wins; equal bids go to seat A (fixed priority, shown in UI).
// Winner spends capacity, earns bid - cost. The sequence is played twice
// with seats swapped; higher total wins the duel, equal totals draw.

export const ORDERS_PER_LEG = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < String(text).length; i++) {
    h ^= String(text).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeOrders(seed) {
  const rnd = mulberry32(hashSeed("orders:" + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_LEG; i++) {
    const units = 1 + Math.floor(rnd() * 5);
    const ceiling = 8 + Math.floor(rnd() * 21);
    orders.push({ index: i + 1, units, ceiling, cost: units * COST_PER_UNIT });
  }
  return orders;
}

function validBid(bid, order, capacity) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacity >= order.units;
}

export function playLeg(orders, botSeatA, botSeatB, seed, leg) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const rows = [];
  for (const order of orders) {
    const view = (seat) => ({
      seed, leg, orderIndex: order.index, ordersLeft: ORDERS_PER_LEG - order.index + 1,
      units: order.units, ceiling: order.ceiling, cost: order.cost,
      capacityLeft: cap[seat], score: score[seat],
      opponentCapacityLeft: cap[seat === "A" ? "B" : "A"],
      opponentScore: score[seat === "A" ? "B" : "A"],
    });
    const rawA = botSeatA.bid(view("A"));
    const rawB = botSeatB.bid(view("B"));
    const okA = validBid(rawA, order, cap.A);
    const okB = validBid(rawB, order, cap.B);
    let winner = null, why = "";
    if (okA && okB) {
      if (rawA < rawB) { winner = "A"; why = "lower bid"; }
      else if (rawB < rawA) { winner = "B"; why = "lower bid"; }
      else { winner = "A"; why = "equal bids — seat A priority"; }
    } else if (okA) { winner = "A"; why = "only valid bid"; }
    else if (okB) { winner = "B"; why = "only valid bid"; }
    else why = order.ceiling <= order.cost ? "ceiling at/below cost — no valid bid exists" : "both passed or bid invalid";
    let profit = 0;
    if (winner) {
      const bid = winner === "A" ? rawA : rawB;
      profit = bid - order.cost;
      cap[winner] -= order.units;
      score[winner] += profit;
    }
    rows.push({
      leg, order: order.index, units: order.units, ceiling: order.ceiling, cost: order.cost,
      bidA: okA ? rawA : null, bidB: okB ? rawB : null,
      rawA: rawA ?? null, rawB: rawB ?? null,
      winner, why, profit,
      capA: cap.A, capB: cap.B, scoreA: score.A, scoreB: score.B,
    });
  }
  return { rows, scoreA: score.A, scoreB: score.B };
}

// A duel: same order sequence twice, seats swapped in leg 2.
export function playDuel(botX, botY, seed) {
  const orders = makeOrders(seed);
  const leg1 = playLeg(orders, botX, botY, seed, 1);
  const leg2 = playLeg(orders, botY, botX, seed, 2);
  const totalX = leg1.scoreA + leg2.scoreB;
  const totalY = leg1.scoreB + leg2.scoreA;
  const log = {
    game: "BotArena", version: 1, seed: String(seed),
    botX: botX.name, botY: botY.name, tiePriority: "seat A",
    orders, leg1: leg1.rows, leg2: leg2.rows,
    totalX, totalY,
    winner: totalX > totalY ? botX.name : totalY > totalX ? botY.name : "draw",
  };
  log.hash = duelLogHash(log);
  return log;
}

export function duelLogHash(log) {
  const copy = { ...log }; delete copy.hash;
  const text = JSON.stringify(copy);
  let h1 = 2166136261, h2 = 424673;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i); h1 = Math.imul(h1, 16777619);
    h2 = (Math.imul(h2, 31) + text.charCodeAt(i)) | 0;
  }
  return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}

export function exportDuelLogJson(log) { return JSON.stringify(log, null, 2); }

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.game !== "BotArena" || !Array.isArray(log.leg1) || !Array.isArray(log.leg2)) {
    throw new Error("Not a BotArena duel log");
  }
  const expected = duelLogHash(log);
  return { log, hashMatches: expected === log.hash, expected };
}
