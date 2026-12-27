# BotArena — replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/dickiyudi/botarena-20261227/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/dickiyudi/botarena-20261227/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete, offline browser app where autonomous bot strategies duel over
sealed-bid delivery orders — watch a duel live, replay a loss order by order,
run a round-robin league, and compare two versions of your own bot on
identical orders.

## Open the app

No build step, no network requests. Serve the `game/` folder with any static
server and open it in desktop Chrome:

    node serve.ts        # then open http://localhost:8080

## The duel

- 30 delivery orders per leg; each needs 1–5 capacity units, ceiling 8–28 pts.
- Each bot starts a leg with 24 capacity. Cost is 3 points per unit.
- Both bots submit one hidden integer bid, or pass. A bid is valid only above
  cost, at or below the ceiling, with enough capacity left.
- Lowest valid bid wins; equal bids go to seat A (fixed priority, shown in UI).
- The winner spends capacity and earns bid − cost. Nobody wins an order with
  no valid bid.
- The same order sequence is played twice with seats swapped. Higher total
  wins the duel; equal totals draw.
- Same seed + same bots = exactly the same duel log. The seed and a short
  hash of the log are shown on the Arena and Replay screens.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play/pause/step/scrub order by
   order with bids, winner, capacity and running score visible.
2. **Replay** — reopen any duel from its seed, step through every order, and
   read why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair home and
   away), wins/draws/losses, league points (3/1/0) and average score.
4. **Compare versions** — Diah v1 vs Diah v2 against the same three
   opponents on the same seeds, with every order where the result changed.
5. **Developer** — the bot interface plus JSON export/import of a full duel
   log, hash-verified on import.

## Built-in bots (deterministic)

Sprint (volume), Marge (margin), Taktik (capacity planner), Zufall-fix
(seeded pseudo-random), Diah v1 and Diah v2 (the developer's own bot).

## Bot interface — add your own bot

A bot is a JavaScript object whose `bid(visibleState)` returns an integer bid
or `null` to pass. It sees the order and its own state, never the opponent's
hidden bid:

    export const myBot = {
      name: "MyBot",
      bid(state) {
        // state: { seed, leg, orderIndex, ordersLeft, units, ceiling, cost,
        //          capacityLeft, score, opponentCapacityLeft, opponentScore }
        if (state.capacityLeft < state.units) return null;
        const room = state.ceiling - state.cost;
        if (room <= 0) return null;
        return state.cost + Math.ceil(room * 0.5);
      },
    };

Add it to `ALL_BOTS` in `game/src/bots.js`. Keep it deterministic — derive
randomness from `state.seed`, never `Math.random()` — so replays stay exact.

## Source layout

- `game/src/engine.js` — duel engine, order generation, log hash, JSON I/O
- `game/src/bots.js` — the six built-in deterministic bots
- `game/src/league.js` — round-robin leaderboard + version comparison
- `game/src/app.js` — the five screens
- `main.ts` — hands `game/` + `screenshots/` in and writes `dossier.json`

MIT licensed — see LICENSE.
