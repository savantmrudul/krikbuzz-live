import { prisma } from "../lib/prisma";
import { generateCommentary, generateInningsSummary } from "../ai/gemini";
import { emitBall } from "../ws/hub";
import { computeScorecard, getRunBucket } from "../lib/scorecard";
import { scoreOverPredictions } from "../routes/predictions";

const simulators: Map<string, NodeJS.Timeout> = new Map();

// Demo match uses 5 overs per innings to stay compact (~60 balls max)
const DEMO_MAX_OVERS = 5;

const TEAMS = {
  team1: {
    name: "India",
    batsmen: ["Rohit Sharma", "Virat Kohli", "Shubman Gill", "Suryakumar Yadav", "Hardik Pandya",
              "Rishabh Pant", "Ravindra Jadeja", "Axar Patel", "Jasprit Bumrah", "Mohammed Siraj", "Kuldeep Yadav"],
    bowlers: ["Jasprit Bumrah", "Mohammed Siraj", "Hardik Pandya", "Ravindra Jadeja", "Kuldeep Yadav", "Axar Patel"],
  },
  team2: {
    name: "Australia",
    batsmen: ["David Warner", "Travis Head", "Steven Smith", "Marnus Labuschagne", "Glenn Maxwell",
              "Mitchell Marsh", "Alex Carey", "Pat Cummins", "Mitchell Starc", "Josh Hazlewood", "Adam Zampa"],
    bowlers: ["Mitchell Starc", "Pat Cummins", "Josh Hazlewood", "Adam Zampa", "Glenn Maxwell", "Mitchell Marsh"],
  },
};

interface SimState {
  innings: number;
  over: number;
  ball: number;
  seq: number;
  battingTeam: keyof typeof TEAMS;
  bowlingTeam: keyof typeof TEAMS;
  batsmanIdx: number;
  strikerIdx: number;
  nonStrikerIdx: number;
  bowlerIdx: number;
  wickets: number;
  loop: number;
  maxOvers: number;
}

const states: Map<string, SimState> = new Map();
const seqLocks: Map<string, boolean> = new Map();

function buildState(seq: number, maxOvers = 20): SimState {
  return {
    innings: 1, over: 0, ball: 1, seq,
    battingTeam: "team1", bowlingTeam: "team2",
    batsmanIdx: 2, strikerIdx: 0, nonStrikerIdx: 1,
    bowlerIdx: 0, wickets: 0, loop: 0, maxOvers,
  };
}

function simulateBallOutcome() {
  const rand = Math.random();
  if (rand < 0.04) return { runs: 0, extras: 1, extraType: "wide", wicket: false, isLegal: false };
  if (rand < 0.08) return { runs: 0, extras: 1, extraType: "no-ball", wicket: false, isLegal: false };
  if (rand > 0.92) {
    const types = ["bowled", "caught", "lbw", "run out", "stumped"];
    return { runs: 0, extras: 0, wicket: true, wicketType: types[Math.floor(Math.random() * types.length)], isLegal: true };
  }
  const r = Math.random();
  const runs = r < 0.35 ? 0 : r < 0.60 ? 1 : r < 0.75 ? 2 : r < 0.80 ? 3 : r < 0.92 ? 4 : 6;
  return { runs, extras: 0, wicket: false, isLegal: true };
}

function deterministicCommentary(b: { batsmanName: string; bowlerName: string; runs: number; wicket: boolean; wicketType?: string | null; extraType?: string | null }) {
  if (b.wicket) return `${b.batsmanName} is out! ${b.wicketType || "Dismissed"}.`;
  if (b.extraType === "wide") return `Wide ball from ${b.bowlerName}.`;
  if (b.extraType === "no-ball") return `No ball! Free hit incoming.`;
  if (b.runs === 6) return `SIX! ${b.batsmanName} launches it into the stands!`;
  if (b.runs === 4) return `FOUR! ${b.batsmanName} finds the boundary!`;
  if (b.runs === 3) return `Three runs, good running.`;
  if (b.runs === 2) return `Two runs, quick between the wickets.`;
  if (b.runs === 1) return `Single taken by ${b.batsmanName}.`;
  return `Dot ball. ${b.bowlerName} beats the bat.`;
}

export async function startSimulator(
  matchId: string, canWrite: () => Promise<boolean> = async () => true, onComplete?: () => Promise<void>
): Promise<void> {
  if (simulators.has(matchId)) {
    clearInterval(simulators.get(matchId)!);
    simulators.delete(matchId);
  }

  const match = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
  const lastBall = await prisma.ball.findFirst({ where: { matchId }, orderBy: { seq: "desc" } });
  const startSeq = (lastBall?.seq || 0) + 1;
  const maxOvers = matchId === "demo" ? DEMO_MAX_OVERS : 20;

  let state: SimState;
  if (lastBall && lastBall.cycle === match.currentCycle) {
    const allBalls = await prisma.ball.findMany({ where: { matchId, cycle: match.currentCycle }, orderBy: { seq: "asc" } });
    state = buildState(startSeq, maxOvers);
    state.innings = lastBall.innings;
    if (state.innings === 2) { state.battingTeam = "team2"; state.bowlingTeam = "team1"; }
    // Reconstruct the strike and legal-ball position from the current innings.
    for (const delivery of allBalls.filter(b => b.innings === state.innings)) {
      if (delivery.extraType === "wide" || delivery.extraType === "no-ball") continue;
      state.ball++;
      if (delivery.runs % 2 === 1) [state.strikerIdx, state.nonStrikerIdx] = [state.nonStrikerIdx, state.strikerIdx];
      if (delivery.wicket) { state.wickets++; state.strikerIdx = state.batsmanIdx++; }
      if (state.ball > 6) {
        state.over++; state.ball = 1; state.bowlerIdx++;
        [state.strikerIdx, state.nonStrikerIdx] = [state.nonStrikerIdx, state.strikerIdx];
      }
    }
    if (state.over >= maxOvers || state.wickets >= 10) {
      if (state.innings === 1) {
        state = { ...buildState(startSeq, maxOvers), innings: 2, battingTeam: "team2", bowlingTeam: "team1" };
      } else if (matchId === "demo") {
        await prisma.match.update({ where: { id: matchId }, data: { currentCycle: { increment: 1 }, currentInnings: 1, status: "LIVE" } });
        state = buildState(startSeq, maxOvers);
      }
    }
  } else {
    state = buildState(startSeq, maxOvers);
  }

  const activeMatch = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
  state.loop = activeMatch.currentCycle;
  states.set(matchId, state);

  const tick = async () => {
    if (seqLocks.get(matchId)) return;
    seqLocks.set(matchId, true);

    try {
      if (!await canWrite()) return;
      const st = states.get(matchId);
      if (!st) return;

      const batting = TEAMS[st.battingTeam];
      const bowling = TEAMS[st.bowlingTeam];
      const batsmanName = batting.batsmen[st.strikerIdx % batting.batsmen.length];
      const bowlerName = bowling.bowlers[st.bowlerIdx % bowling.bowlers.length];
      const { runs, extras, extraType, wicket, wicketType, isLegal } = simulateBallOutcome();

      const prevBalls = await prisma.ball.findMany({
        where: { matchId, cycle: st.loop, innings: st.innings },
        select: { runs: true, extras: true, wicket: true },
      });
      const totalRuns = prevBalls.reduce((s, b) => s + b.runs + b.extras, 0) + runs + extras;
      const totalWickets = prevBalls.filter(b => b.wicket).length + (wicket ? 1 : 0);

      const thisSeq = st.seq;
      const thisOver = st.over;
      const thisBall = st.ball;
      const thisInnings = st.innings;

      const fallback = deterministicCommentary({ batsmanName, bowlerName, runs, wicket, wicketType, extraType });

      // Recheck the lease after database reads and before committing a delivery.
      if (!await canWrite()) return;
      const ball = await prisma.ball.create({
        data: {
          matchId, cycle: st.loop, seq: thisSeq, innings: thisInnings, over: thisOver, ball: thisBall,
          batsmanName, bowlerName, runs, extras,
          extraType: extraType || null, wicket,
          wicketType: wicketType || null,
          wicketPlayer: wicket ? batsmanName : null,
          commentary: fallback,
        },
      });

      await emitBall(matchId, { type: "ball", ...ball });

      // Generate commentary asynchronously after the ball is persisted.
      generateCommentary({
        batsmanName, bowlerName, runs, extras, extraType,
        wicket, wicketType, over: thisOver, ball: thisBall,
        totalRuns, totalWickets,
      }, true)
        .then(async (aiCommentary) => {
          if (aiCommentary !== fallback) {
            await prisma.ball.update({ where: { id: ball.id }, data: { commentary: aiCommentary } });
            emitBall(matchId, { type: "commentary_update", seq: thisSeq, commentary: aiCommentary });
          }
        })
        .catch(() => {});

      // Advance state
      if (isLegal) {
        st.ball++;
        st.seq++;
        if (runs % 2 === 1) {
          [st.strikerIdx, st.nonStrikerIdx] = [st.nonStrikerIdx, st.strikerIdx];
        }
        if (wicket) {
          st.wickets++;
          st.strikerIdx = st.batsmanIdx++;
          if (st.wickets >= 10 || st.batsmanIdx > batting.batsmen.length) {
            await scoreOverPredictions(matchId, st.innings, st.over, st.loop);
            if (await canWrite()) await endInnings(matchId, st, onComplete); return;
          }
        }
        if (st.ball > 6) {
          const completedOver = st.over;
          st.over++;
          st.ball = 1;
          st.bowlerIdx++;
          [st.strikerIdx, st.nonStrikerIdx] = [st.nonStrikerIdx, st.strikerIdx];
          await scoreOverPredictions(matchId, st.innings, completedOver, st.loop);
          emitBall(matchId, { type: "leaderboard_update", over: completedOver });
          if (st.over >= st.maxOvers) {
            if (await canWrite()) await endInnings(matchId, st, onComplete); return;
          }
        }
      } else {
        st.seq++;
      }
      states.set(matchId, st);

    } catch (err: unknown) {
      if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2002") {
        console.warn(`[simulator] seq collision on ${matchId}, re-syncing...`);
        const latest = await prisma.ball.findFirst({ where: { matchId }, orderBy: { seq: "desc" } });
        if (!await canWrite()) return;
        const st = states.get(matchId);
        if (st && latest) st.seq = latest.seq + 1;
      } else {
        console.error("[simulator] tick error:", err);
      }
    } finally {
      seqLocks.set(matchId, false);
    }
  };

  simulators.set(matchId, setInterval(tick, 3000));
}

async function endInnings(matchId: string, st: SimState, onComplete?: () => Promise<void>): Promise<void> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) return;

  if (st.innings === 1) {
    // Generate innings summary
    const balls = await prisma.ball.findMany({ where: { matchId, cycle: st.loop, innings: 1 }, orderBy: { seq: "asc" } });
    const sc = computeScorecard(balls);
    const inn1 = sc["1"];
    if (inn1) {
      const topBat = Object.values(inn1.batsmen).sort((a, b) => b.runs - a.runs)[0];
      const topBowl = Object.values(inn1.bowlers).sort((a, b) => b.wickets - a.wickets)[0];
      generateInningsSummary({
        innings: 1, runs: inn1.runs, wickets: inn1.wickets, overs: inn1.overs, team: match.team1,
        topBatsman: { name: topBat?.name || "N/A", runs: topBat?.runs || 0, balls: topBat?.balls || 0 },
        topBowler: { name: topBowl?.name || "N/A", wickets: topBowl?.wickets || 0, runs: topBowl?.runs || 0 },
        highlights: balls.filter(b => b.wicket || b.runs >= 4).slice(0, 3)
          .map(b => ({ over: b.over, ball: b.ball, event: b.wicket ? "wicket" : `${b.runs} runs`, player: b.batsmanName })),
      }).then(summary => emitBall(matchId, { type: "innings_summary", innings: 1, summary }))
        .catch(() => {});
    }

    // Start 2nd innings
    const batting: keyof typeof TEAMS = st.battingTeam === "team1" ? "team2" : "team1";
    const bowling: keyof typeof TEAMS = st.bowlingTeam === "team1" ? "team2" : "team1";
    await prisma.match.update({ where: { id: matchId }, data: { currentInnings: 2 } });
    states.set(matchId, {
      innings: 2, over: 0, ball: 1, seq: st.seq,
      battingTeam: batting, bowlingTeam: bowling,
      batsmanIdx: 2, strikerIdx: 0, nonStrikerIdx: 1,
      bowlerIdx: 0, wickets: 0, loop: st.loop, maxOvers: st.maxOvers,
    });
  } else {
    await prisma.match.update({ where: { id: matchId }, data: { status: "COMPLETED" } });
    emitBall(matchId, { type: "match_complete", matchId });

    if (matchId === "demo") {
      const updated = await prisma.match.update({
        where: { id: matchId }, data: { status: "LIVE", currentInnings: 1, currentCycle: { increment: 1 } }
      });
      const next = buildState(st.seq, DEMO_MAX_OVERS);
      next.loop = updated.currentCycle;
      states.set(matchId, next);
      emitBall(matchId, { type: "match_reset", cycle: next.loop });
    } else {
      stopSimulator(matchId);
      await onComplete?.();
    }
  }
}

export function stopSimulator(matchId: string): void {
  const timer = simulators.get(matchId);
  if (timer) { clearInterval(timer); simulators.delete(matchId); states.delete(matchId); seqLocks.delete(matchId); }
}
