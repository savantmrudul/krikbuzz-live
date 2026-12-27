import { Request, Response, NextFunction } from "express";

// 5 messages per 10 seconds per user per match
const store = new Map<string, { count: number; resetAt: number }>();

export function getRateLimiter() {
  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    const userId = (req as Request & { user?: { id: string } }).user?.id;
    const matchId = req.params.id as string;
    if (!userId) { next(); return; }

    const key = `${userId}:${matchId}`;
    const now = Date.now();
    const window = 10_000;
    const limit = 5;

    const record = store.get(key);

    if (!record || now > record.resetAt) {
      // Fresh window — this is message #1
      store.set(key, { count: 1, resetAt: now + window });
      next();
      return;
    }

    // Already have a record in the current window
    if (record.count >= limit) {
      res.status(429).json({
        error: "Rate limit exceeded. Max 5 messages per 10 seconds.",
        retryAfter: Math.ceil((record.resetAt - now) / 1000),
      });
      return;
    }

    record.count++;
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, val] of store.entries()) {
    if (now > val.resetAt) store.delete(key);
  }
}, 60_000).unref();
