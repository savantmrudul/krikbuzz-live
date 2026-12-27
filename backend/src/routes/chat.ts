import { Router, Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma";
import { authenticate, AuthRequest } from "../middleware/auth";
import { moderateChat } from "../ai/gemini";
import { emitChat } from "../ws/hub";
import { getRateLimiter } from "../middleware/rateLimit";

const router = Router({ mergeParams: true });
const chatRateLimiter = getRateLimiter();
const pid = (req: Request): string => req.params.id as string;

// Pre-moderation middleware — runs BEFORE rate limiter so abusive msgs don't burn a slot
async function preModerate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { text } = (req.body || {}) as { text?: string };
  if (!text || text.trim().length === 0) { next(); return; } // Let handler return 400

  // Hardcoded block for obvious abuse patterns (fast, no API needed)
  const lower = text.toLowerCase();
  const hardBlocked = [
    "kill yourself", "kys", "go die", "worthless idiot", "piece of shit",
    "fuck you", "you are a", "stupid", "idiot", "moron", "retard",
    "hate you", "you suck", "loser",
  ];
  if (hardBlocked.some((p) => lower.includes(p))) {
    res.status(422).json({ error: "Message blocked by moderation", reason: "Abusive language detected" });
    return;
  }

  // AI moderation for borderline cases (3s timeout, fail open)
  const modResult = await Promise.race([
    moderateChat(text),
    new Promise<{ ok: boolean }>((resolve) => setTimeout(() => resolve({ ok: true }), 3000)),
  ]);

  if (!modResult.ok) {
    res.status(422).json({
      error: "Message blocked by moderation",
      reason: (modResult as { ok: boolean; reason?: string }).reason,
    });
    return;
  }

  next();
}

// GET /api/matches/:id/chat
router.get("/", async (req: Request, res: Response): Promise<void> => {
  try {
    const chats = await prisma.chat.findMany({
      where: { matchId: pid(req) },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { id: true, name: true } } },
    });
    res.json({ chats: chats.reverse() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/matches/:id/chat
// Order: authenticate → moderate (blocks abuse before counting) → rate limit → save → broadcast
router.post("/", authenticate, preModerate, chatRateLimiter, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { text } = (req.body || {}) as { text?: string };
    const matchId = pid(req);
    const userId = req.user!.id;

    if (!text || text.trim().length === 0) { res.status(400).json({ error: "text is required" }); return; }
    if (text.length > 300) { res.status(400).json({ error: "Message too long (max 300 chars)" }); return; }

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
    const chat = await prisma.chat.create({ data: { matchId, userId, text: text.trim() } });
    const payload = { id: chat.id, matchId, text: chat.text, createdAt: chat.createdAt.toISOString(), user };

    await emitChat(matchId, payload);
    res.status(201).json({ chat: payload });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
