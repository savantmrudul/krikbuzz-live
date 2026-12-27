import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { authenticate, AuthRequest } from "../middleware/auth";
import { answerMatchQuestion } from "../ai/gemini";
import { computeScorecard } from "../lib/scorecard";

const router = Router({ mergeParams: true });
const pid = (req: Request): string => req.params.id as string;

// POST /api/matches/:id/ask
router.post("/", authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { question } = (req.body || {}) as { question?: string };
    const matchId = pid(req);

    if (!question || question.trim().length === 0) {
      res.status(400).json({ error: "question is required" });
      return;
    }

    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) { res.status(404).json({ error: "Match not found" }); return; }

    const balls = await prisma.ball.findMany({
      where: { matchId, cycle: match.currentCycle },
      orderBy: { seq: "asc" },
    });

    const scorecard = computeScorecard(balls);
    const inningsKeys = Object.keys(scorecard);
    const inningsData = inningsKeys.length > 0 ? scorecard[inningsKeys[0]] : undefined;

    const topBatsmen = inningsData
      ? Object.values(inningsData.batsmen)
          .sort((a, b) => b.runs - a.runs)
          .slice(0, 5)
          .map((b) => ({ name: b.name, runs: b.runs, balls: b.balls }))
      : [];
    const topBowlers = inningsData
      ? Object.values(inningsData.bowlers)
          .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
          .slice(0, 5)
          .map((b) => ({ name: b.name, wickets: b.wickets, runs: b.runs, overs: b.overs }))
      : [];

    const lastBalls = balls.slice(-10).map((b) => ({
      over: b.over,
      ball: b.ball,
      runs: b.runs,
      wicket: b.wicket,
      batsmanName: b.batsmanName,
      commentary: b.commentary,
    }));

    const answer = await answerMatchQuestion(question, {
      matchTitle: match.title,
      team1: match.team1,
      team2: match.team2,
      scorecard: scorecard as unknown as Record<string, unknown>,
      topBatsmen,
      topBowlers,
      totalBalls: balls.length,
      lastBalls,
    });

    res.json({ answer });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
