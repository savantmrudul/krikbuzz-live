import Redis from "ioredis";

const channel = (process.env.REDIS_PREFIX || "krikbuzz") + ":events";
let publisher: Redis | undefined;
let subscriber: Redis | undefined;
let subscribed = false;
let onMessage: (matchId: string, payload: Record<string, unknown>) => void = () => {};
let onDisconnect: () => void = () => {};

export function redisEnabled() { return Boolean(process.env.REDIS_URL); }
export function redisPrefix() { return process.env.REDIS_PREFIX || "krikbuzz"; }
export function redisReady() {
  return !redisEnabled() || Boolean(subscribed && publisher?.status === "ready" && subscriber?.status === "ready");
}
export function redisCommands() { return publisher; }

export async function initRedis(
  receive: (matchId: string, payload: Record<string, unknown>) => void,
  disconnect: () => void
) {
  onMessage = receive;
  onDisconnect = disconnect;
  if (!redisEnabled()) return;
  const options = {
    lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 1, connectTimeout: 5000
  };
  publisher = new Redis(process.env.REDIS_URL!, options);
  subscriber = new Redis(process.env.REDIS_URL!, options);
  const lost = () => { subscribed = false; onDisconnect(); };
  publisher.on("close", lost);
  subscriber.on("close", lost);
  publisher.on("error", err => console.error("[redis publisher]", err.message));
  subscriber.on("error", err => console.error("[redis subscriber]", err.message));
  subscriber.on("message", (name, raw) => {
    if (name !== channel) return;
    try {
      const event = JSON.parse(raw) as { matchId?: unknown; payload?: unknown };
      if (typeof event.matchId === "string" && event.payload && typeof event.payload === "object") {
        onMessage(event.matchId, event.payload as Record<string, unknown>);
      }
    } catch (err) { console.error("[redis event]", err); }
  });
  const resubscribe = () => {
    if (publisher?.status !== "ready" || subscriber?.status !== "ready") return;
    void subscriber.subscribe(channel).then(() => { subscribed = true; })
      .catch(err => console.error("[redis subscribe]", err.message));
  };
  publisher.on("ready", resubscribe);
  subscriber.on("ready", resubscribe);
  try {
    await Promise.all([publisher.connect(), subscriber.connect()]);
    await subscriber.subscribe(channel);
    subscribed = true;
  } catch (err) {
    publisher.disconnect();
    subscriber.disconnect();
    throw err;
  }
}

export async function publishEvent(matchId: string, payload: Record<string, unknown>) {
  if (!publisher || !redisReady()) throw new Error("Redis event bus is unavailable");
  await publisher.publish(channel, JSON.stringify({ matchId, payload }));
}
export function closeRedis() {
  subscribed = false;
  publisher?.disconnect();
  subscriber?.disconnect();
}
