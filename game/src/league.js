// Round-robin leaderboard and version comparison, built on the duel engine.
import { playDuel } from "./engine.js";

// Every pair plays both seat orders (playDuel already swaps seats per leg,
// so a pair meets on two seeds: home seed and away seed).
export function runLeaderboard(bots, baseSeed) {
  const table = new Map(bots.map((b) => [b.name, {
    name: b.name, color: b.color, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const tag of ["home", "away"]) {
        const seed = `${baseSeed}-${bots[i].name}-vs-${bots[j].name}-${tag}`;
        const log = playDuel(bots[i], bots[j], seed);
        duels.push(log);
        const a = table.get(bots[i].name), b = table.get(bots[j].name);
        a.played++; b.played++;
        a.scoreFor += log.totalX; a.scoreAgainst += log.totalY;
        b.scoreFor += log.totalY; b.scoreAgainst += log.totalX;
        if (log.totalX > log.totalY) { a.wins++; b.losses++; a.points += 3; }
        else if (log.totalY > log.totalX) { b.wins++; a.losses++; b.points += 3; }
        else { a.draws++; b.draws++; a.points += 1; b.points += 1; }
      }
    }
  }
  const rows = [...table.values()].map((r) => ({
    ...r, avgScore: r.played ? +(r.scoreFor / r.played).toFixed(1) : 0,
    diff: r.scoreFor - r.scoreAgainst,
  })).sort((x, y) => y.points - x.points || y.diff - x.diff || y.avgScore - x.avgScore);
  return { rows, duels };
}

// Version X vs version Y against the same three opponents on the same seeds.
export function compareVersions(botX, botY, opponents, seeds) {
  const perOpponent = [];
  let totalX = 0, totalY = 0;
  for (const opp of opponents) {
    let sx = 0, sy = 0, so = 0;
    const changedOrders = [];
    for (const seed of seeds) {
      const logX = playDuel(botX, opp, seed);
      const logY = playDuel(botY, opp, seed);
      sx += logX.totalX; sy += logY.totalX; so += logX.totalY;
      const rowsX = [...logX.leg1, ...logX.leg2];
      const rowsY = [...logY.leg1, ...logY.leg2];
      for (let k = 0; k < rowsX.length; k++) {
        const rx = rowsX[k], ry = rowsY[k];
        // Normalise to "our bot won?" per leg seat.
        const wonX = rx.winner === (rx.leg === 1 ? "A" : "B");
        const wonY = ry.winner === (ry.leg === 1 ? "A" : "B");
        if (wonX !== wonY || rx.profit !== ry.profit) {
          changedOrders.push({
            seed, leg: rx.leg, order: rx.order, units: rx.units, ceiling: rx.ceiling,
            xBid: rx.leg === 1 ? rx.bidA : rx.bidB, yBid: ry.leg === 1 ? ry.bidA : ry.bidB,
            xWon: wonX, yWon: wonY, xProfit: wonX ? rx.profit : 0, yProfit: wonY ? ry.profit : 0,
          });
        }
      }
    }
    totalX += sx; totalY += sy;
    perOpponent.push({ opponent: opp.name, color: opp.color, scoreX: sx, scoreY: sy, opponentScore: so, changedOrders });
  }
  return { botX: botX.name, botY: botY.name, seeds, perOpponent, totalX, totalY, delta: totalY - totalX };
}
