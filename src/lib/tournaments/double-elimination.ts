import { dependencies, makeDraw, type Source } from "../rehearsal/draw.ts";
import { outcomeWinner, type Match } from "./round-robin.ts";

export const doubleEliminationPhases = ["Winners’ bracket", "Losers’ bracket", "Grand final", "Final reset"] as const;
type Phase = (typeof doubleEliminationPhases)[number];
type Feed = { entry: number } | { match: string; side: "winner" | "loser" };
export type DoubleEliminationGame = {
  id: string; number: number; round: number; phase: Phase; a: Feed; b: Feed; resetAfter?: string;
};

export function doubleEliminationGames(seeds: readonly number[]): DoubleEliminationGame[] {
  const draw = makeDraw([{
    id: "double", name: "Double elimination", format: "double-elimination", unit: "singles", groups: [],
    entries: seeds.map((entry, index) => ({ id: String(entry), name: "", seed: index + 1, players: [] })),
  }]);
  const rounds = new Map<string, number>();
  const feed = (source: Source): Feed => {
    if (source.type === "qualifier") throw new Error("Double elimination cannot have pool qualifiers.");
    return source.type === "entry" ? { entry: Number(source.id) } : { match: source.id, side: source.type };
  };
  return draw.games.map(game => {
    const round = 1 + Math.max(0, ...dependencies(draw, game).map(id => rounds.get(id)!));
    rounds.set(game.id, round);
    const phase: Phase = game.onlyIfBWon ? "Final reset" : game.stage === "Grand final" ? "Grand final" :
      game.stage === "Winners’ bracket" ? "Winners’ bracket" : "Losers’ bracket";
    return { id: game.id, number: game.number, round, phase, a: feed(game.a), b: feed(game.b),
      ...(game.onlyIfBWon ? { resetAfter: game.onlyIfBWon } : {}) };
  }).sort((a, b) => a.round - b.round || a.number - b.number);
}

export function doubleEliminationMatches(games: readonly DoubleEliminationGame[], previous: readonly Match[]): Match[] {
  const existing = new Map(previous.map(match => [match.id, match]));
  const results = new Map<string, { winner: number; loser: number; side: "a" | "b" }>();
  const resolve = (feed: Feed) => "entry" in feed ? feed.entry : results.get(feed.match)?.[feed.side] ?? -1;

  return games.flatMap(game => {
    const final = game.resetAfter ? results.get(game.resetAfter) : undefined;
    if (final?.side === "a") return [];
    const pendingReset = !!game.resetAfter && !final;
    const a = pendingReset ? -1 : resolve(game.a);
    const b = pendingReset ? -1 : resolve(game.b);
    const prior = existing.get(game.id);
    const { court, courtId, date, time, walkoverNotBefore } = prior ?? {};
    const match: Match = {
      ...(prior?.a === a && prior.b === b ? prior : { court, courtId, date, time, walkoverNotBefore }),
      id: game.id, a, b, stage: "knockout", round: game.round, bracketPhase: game.phase, bracketNumber: game.number,
    };
    if (match.outcome) {
      const side = outcomeWinner(match.outcome);
      results.set(match.id, { side, winner: match[side], loser: match[side === "a" ? "b" : "a"] });
    }
    return [match];
  });
}
