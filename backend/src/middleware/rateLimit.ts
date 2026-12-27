import { Request, Response, NextFunction } from "express";
import { redisCommands, redisEnabled, redisPrefix, redisReady } from "../redis/bus";

const store = new Map<string, { count: number; resetAt: number }>();
const windowMs = 10000;
const limit = 5;
const consume = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return {n,redis.call('PTTL',KEYS[1])}";

export async function consumeChatSlot(userId: string, matchId: string) {
  const key = userId + ":" + matchId;
  if (redisEnabled()) {
    if (!redisReady()) throw new Error("Rate limiter unavailable");
    const result = await redisCommands()!.eval(consume, 1, redisPrefix() + ":chat:rate:" + key, String(windowMs)) as [number, number];
    return { allowed: Number(result[0]) <= limit, retryAfter: Math.max(1, Math.ceil(Number(result[1]) / 1000)) };
  }
  const now = Date.now();
  let record = store.get(key);
  if (!record || now >= record.resetAt) {
    record = { count: 0, resetAt: now + windowMs };
    store.set(key, record);
  }
  record.count++;
  return { allowed: record.count <= limit, retryAfter: Math.max(1, Math.ceil((record.resetAt - now) / 1000)) };
}

export function getRateLimiter() {
  return async function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
    const userId = (req as Request & { user?: { id: string } }).user?.id;
    if (!userId) { next(); return; }
    try {
      const slot = await consumeChatSlot(userId, req.params.id as string);
      if (!slot.allowed) {
        res.status(429).json({ error: "Rate limit exceeded. Max 5 messages per 10 seconds.", retryAfter: slot.retryAfter });
        return;
      }
      next();
    } catch {
      res.status(503).json({ error: "Chat rate limiter unavailable. Please retry." });
    }
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, value] of store) if (now >= value.resetAt) store.delete(key);
}, 60000).unref();
