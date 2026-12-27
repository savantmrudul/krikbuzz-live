import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { authenticate, requireAdmin, AuthRequest } from "../middleware/auth";
import { computeScorecard } from "../lib/scorecard";
import { startManagedSimulator, stopManagedSimulator } from "../simulator/coordinator";

const router = Router();
const pid = (req: Request): string => req.params.id as string;

// GET /api/matches
router.get("/", async (_req: Request, res: Response): Promise<void> => {
  try {
    const matches = await prisma.match.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { balls: true, chats: true } } },
    });
    res.json({ matches });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/matches/:id
router.get("/:id", async (req: Request, res: Response): Promise<void> => {
  try {
    const match = await prisma.match.findUnique({ where: { id: pid(req) } });
    if (!match) { res.status(404).json({ error: "Match not found" }); return; }
    const balls = await prisma.ball.findMany({ where: { matchId: pid(req), cycle: match.currentCycle }, orderBy: { seq: "asc" } });
    const latest = await prisma.ball.findFirst({ where: { matchId: pid(req) }, orderBy: { seq: "desc" }, select: { seq: true } });
    res.json({ match, scorecard: computeScorecard(balls), latestSeq: latest?.seq ?? 0 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/matches/:id/balls?since=<seq>  — no take cap, returns all balls after since
router.get("/:id/balls", async (req: Request, res: Response): Promise<void> => {
  try {
    const since = parseInt(req.query.since as string) || 0;
    const balls = await prisma.ball.findMany({
      where: { matchId: pid(req), seq: { gt: since }, ...(req.query.cycle !== undefined && Number.isSafeInteger(Number(req.query.cycle)) ? { cycle: Number(req.query.cycle) } : {}) },
      orderBy: { seq: "asc" },
    });
    res.json({ balls });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/matches/:id/scorecard
router.get("/:id/scorecard", async (req: Request, res: Response): Promise<void> => {
  try {
    const match = await prisma.match.findUnique({ where: { id: pid(req) } });
    if (!match) { res.status(404).json({ error: "Match not found" }); return; }
    const balls = await prisma.ball.findMany({ where: { matchId: pid(req), cycle: match.currentCycle }, orderBy: { seq: "asc" } });
    res.json({ scorecard: computeScorecard(balls) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/matches/:id/leaderboard
router.get("/:id/leaderboard", async (req: Request, res: Response): Promise<void> => {
  try {
    const matchId = pid(req);
    const predictions = await prisma.prediction.findMany({
      where: { matchId },
      include: { user: { select: { id: true, name: true } } },
    });
    const scores: Record<string, { userId: string; name: string; score: number; correct: number; total: number }> = {};
    for (const p of predictions) {
      if (!scores[p.userId]) scores[p.userId] = { userId: p.userId, name: p.user.name, score: 0, correct: 0, total: 0 };
      scores[p.userId].score += p.score;
      scores[p.userId].total++;
      if (p.correct) scores[p.userId].correct++;
    }
    const leaderboard = Object.values(scores).sort((a, b) => b.score - a.score).map((e, i) => ({ rank: i + 1, ...e }));
    res.json({ leaderboard });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/matches — admin only
router.post("/", authenticate, requireAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { title, team1, team2, id } = req.body;
    if (!title || !team1 || !team2) { res.status(400).json({ error: "title, team1 and team2 are required" }); return; }
    const match = await prisma.match.create({ data: { id: id || undefined, title, team1, team2, status: "SCHEDULED" } });
    res.status(201).json({ match });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/matches/:id/simulate — admin only
router.post("/:id/simulate", authenticate, requireAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { action } = req.body;
    const matchId = pid(req);

    if (action === "stop") {
      await stopManagedSimulator(matchId);
      res.json({ status: "stopped" });
      return;
    }

    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) { res.status(404).json({ error: "Match not found" }); return; }

    await prisma.match.update({ where: { id: matchId }, data: { status: "LIVE" } });
    await startManagedSimulator(matchId);
    res.json({ status: "started", matchId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
