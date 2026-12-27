import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { authenticate, AuthRequest } from "../middleware/auth";
import { getRunBucket } from "../lib/scorecard";

const router = Router({ mergeParams: true });
const pid = (req: Request): string => req.params.id as string;

// POST /api/matches/:id/predictions
router.post("/", authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { innings, over, bucket } = (req.body || {}) as { innings?: unknown; over?: unknown; bucket?: string };
    const userId = req.user!.id;
    const matchId = pid(req);

    if (!innings || over === undefined || !bucket) {
      res.status(400).json({ error: "innings, over and bucket are required" });
      return;
    }
    const validBuckets = ["0-5", "6-10", "11+"];
    if (!validBuckets.includes(bucket)) {
      res.status(400).json({ error: "bucket must be 0-5, 6-10, or 11+" });
      return;
    }

    if (!Number.isInteger(innings) || ![1, 2].includes(Number(innings)) || !Number.isInteger(over) || Number(over) < 0) {
      res.status(400).json({ error: "Invalid innings or over" }); return;
    }
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) { res.status(404).json({ error: "Match not found" }); return; }
    const cycle = match.currentCycle;
    // Check if the over has already started (locked)
    const overBall = await prisma.ball.findFirst({
      where: { matchId, cycle, innings: Number(innings), over: Number(over) },
    });
    if (overBall) {
      res.status(409).json({ error: "This over has already started. Predictions are locked." });
      return;
    }

    // One prediction per fan per over
    const existing = await prisma.prediction.findUnique({
      where: {
        userId_matchId_cycle_innings_over: {
          userId,
          matchId,
          cycle,
          innings: Number(innings),
          over: Number(over),
        },
      },
    });
    if (existing) {
      res.status(409).json({ error: "You already predicted for this over" });
      return;
    }

    const prediction = await prisma.prediction.create({
      data: { userId, matchId, cycle, innings: Number(innings), over: Number(over), bucket },
    });

    res.status(201).json({ prediction });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/matches/:id/leaderboard
router.get("/leaderboard", async (req: Request, res: Response): Promise<void> => {
  try {
    const matchId = pid(req);
    const predictions = await prisma.prediction.findMany({
      where: { matchId },
      include: { user: { select: { id: true, name: true } } },
    });

    const scores: Record<string, { userId: string; name: string; score: number; correct: number; total: number }> = {};
    for (const p of predictions) {
      if (!scores[p.userId]) {
        scores[p.userId] = { userId: p.userId, name: p.user.name, score: 0, correct: 0, total: 0 };
      }
      scores[p.userId].score += p.score;
      scores[p.userId].total++;
      if (p.correct) scores[p.userId].correct++;
    }

    const leaderboard = Object.values(scores)
      .sort((a, b) => b.score - a.score)
      .map((entry, idx) => ({ rank: idx + 1, ...entry }));

    res.json({ leaderboard });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Called internally after each over completes to score predictions
export async function scoreOverPredictions(matchId: string, innings: number, over: number, cycle = 0): Promise<void> {
  try {
    const balls = await prisma.ball.findMany({ where: { matchId, cycle, innings, over } });
    const overRuns = balls.reduce((sum, b) => sum + b.runs + b.extras, 0);
    const actualBucket = getRunBucket(overRuns);

    const predictions = await prisma.prediction.findMany({ where: { matchId, innings, over } });
    for (const p of predictions) {
      let score = 0;
      let correct = false;
      if (p.bucket === actualBucket) {
        score = 10;
        correct = true;
      } else {
        const buckets = ["0-5", "6-10", "11+"];
        const predIdx = buckets.indexOf(p.bucket);
        const actIdx = buckets.indexOf(actualBucket);
        if (Math.abs(predIdx - actIdx) === 1) score = 3;
      }
      await prisma.prediction.update({ where: { id: p.id }, data: { score, correct } });
    }
  } catch (err) {
    console.error("scoreOverPredictions error", err);
  }
}

export default router;
