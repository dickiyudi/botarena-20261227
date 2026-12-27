// Built-in deterministic bots. Bot interface: bid(visibleState) -> integer bid or null (pass).
// visibleState: { seed, leg, orderIndex, ordersLeft, units, ceiling, cost,
//                 capacityLeft, score, opponentCapacityLeft, opponentScore }
import { hashSeed, mulberry32 } from "./engine.js";

const clampBid = (bid, s) => {
  if (s.capacityLeft < s.units || s.ceiling <= s.cost) return null;
  const b = Math.max(s.cost + 1, Math.min(s.ceiling, Math.round(bid)));
  return b > s.cost ? b : null;
};
const room = (s) => s.ceiling - s.cost;

// Sprint: bids just above cost to win volume early.
export const sprintBot = {
  name: "Sprint", tag: "volume hunter", color: "#ffb020",
  describe: "Bids cost+1..2 to win almost every order until capacity runs out.",
  bid: (s) => clampBid(s.cost + 1 + (s.units >= 4 ? 1 : 0), s),
};

// Marge: only plays fat margins.
export const margeBot = {
  name: "Marge", tag: "margin keeper", color: "#ff5d8f",
  describe: "Passes unless the ceiling leaves at least 8 points of room, then bids for margin.",
  bid: (s) => (room(s) < 8 ? null : clampBid(s.cost + Math.ceil(room(s) * 0.72), s)),
};

// Taktik: adapts to remaining capacity vs orders left.
export const taktikBot = {
  name: "Taktik", tag: "capacity planner", color: "#38d6c4",
  describe: "Prices capacity by scarcity: cheap when capacity is plentiful, dear when it is scarce.",
  bid: (s) => {
    if (s.capacityLeft < s.units || room(s) <= 0) return null;
    const scarcity = s.capacityLeft / Math.max(1, s.ordersLeft); // units per order left
    const frac = scarcity > 1.4 ? 0.22 : scarcity > 0.9 ? 0.42 : scarcity > 0.55 ? 0.62 : 0.85;
    if (scarcity <= 0.55 && room(s) < 5) return null; // save last units for fat orders
    return clampBid(s.cost + Math.max(1, Math.ceil(room(s) * frac)), s);
  },
};

// Zufall-fix: seeded pseudo-random, same seed -> same bids.
export const zufallBot = {
  name: "Zufall-fix", tag: "seeded chaos", color: "#9b8cff",
  describe: "Pseudo-random bids from a fixed seed stream — replayable chaos.",
  bid: (s) => {
    const rnd = mulberry32(hashSeed(`zufall:${s.seed}:${s.leg}:${s.orderIndex}`))();
    if (rnd < 0.15) return null;
    return clampBid(s.cost + 1 + Math.floor(rnd * Math.max(1, room(s))), s);
  },
};

// Diah v1 / v2: the developer's own bot, two versions for comparison.
export const diahV1Bot = {
  name: "Diah v1", tag: "density gate 55%", color: "#7ee081",
  describe: "Bids only when profit density clears 55% of the room; flat pricing.",
  bid: (s) => (room(s) / s.units < 2.2 ? null : clampBid(s.cost + Math.ceil(room(s) * 0.55), s)),
};
export const diahV2Bot = {
  name: "Diah v2", tag: "density gate + endgame", color: "#4cc38a",
  describe: "v1 plus scarcity pricing and endgame urgency: dearer when capacity is scarce, spends leftovers cheaply in the last 4 orders.",
  bid: (s) => {
    if (s.ordersLeft <= 4 && s.capacityLeft >= s.units && room(s) > 0) {
      return clampBid(s.cost + Math.max(1, Math.ceil(room(s) * 0.2)), s);
    }
    if (room(s) / s.units < 2.2) return null;
    const scarcity = s.capacityLeft / Math.max(1, s.ordersLeft);
    const frac = scarcity > 1.2 ? 0.45 : 0.62;
    return clampBid(s.cost + Math.ceil(room(s) * frac), s);
  },
};

export const ALL_BOTS = [sprintBot, margeBot, taktikBot, zufallBot, diahV1Bot, diahV2Bot];
export const botByName = (name) => ALL_BOTS.find((b) => b.name === name) || ALL_BOTS[0];
