import { randomUUID } from "crypto";
import { redisCommands, redisEnabled, redisPrefix, redisReady } from "../redis/bus";
import { startSimulator, stopSimulator } from "./ballSimulator";

const instance = randomUUID();
const ttl = Math.max(10000, Number(process.env.SIM_LEASE_MS) || 20000);
const owned = new Set<string>();
let timer: NodeJS.Timeout | undefined;
let reconciling = false;
const activeKey = () => redisPrefix() + ":sim:active";
const leaseKey = (id: string) => redisPrefix() + ":sim:lease:" + id;
const renew = "if redis.call('GET', KEYS[1]) == ARGV[1] and redis.call('SISMEMBER', KEYS[2], ARGV[2]) == 1 then return redis.call('PEXPIRE', KEYS[1], ARGV[3]) else return 0 end";
const valid = "if redis.call('GET', KEYS[1]) == ARGV[1] and redis.call('SISMEMBER', KEYS[2], ARGV[2]) == 1 then return 1 else return 0 end";
const release = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";

async function owns(id: string) {
  const r = redisCommands();
  if (!r || !redisReady() || !owned.has(id)) return false;
  try { return Number(await r.eval(valid, 2, leaseKey(id), activeKey(), instance, id)) === 1; }
  catch { return false; }
}
async function relinquish(id: string) {
  stopSimulator(id);
  owned.delete(id);
  try { await redisCommands()?.eval(release, 1, leaseKey(id), instance); } catch { /* Lease expires. */ }
}
async function reconcile() {
  if (reconciling) return;
  reconciling = true;
  try {
    const r = redisCommands();
    if (!r || !redisReady()) {
      for (const id of [...owned]) await relinquish(id);
      return;
    }
    for (const id of [...owned]) {
      const ok = Number(await r.eval(renew, 2, leaseKey(id), activeKey(), instance, id, String(ttl)));
      if (!ok) await relinquish(id);
    }
    for (const id of await r.smembers(activeKey())) {
      if (owned.has(id)) continue;
      if (await r.set(leaseKey(id), instance, "PX", ttl, "NX") !== "OK") continue;
      owned.add(id);
      try {
        if (!await owns(id)) { await relinquish(id); continue; }
        await startSimulator(id, () => owns(id), async () => {
          await r.srem(activeKey(), id);
          await relinquish(id);
        });
      } catch (err) {
        console.error("[simulator lease start]", err);
        await relinquish(id);
      }
    }
  } catch (err) {
    console.error("[simulator coordination]", (err as Error).message);
    for (const id of [...owned]) await relinquish(id);
  } finally { reconciling = false; }
}

export async function initializeSimulators() {
  if (!redisEnabled()) { await startSimulator("demo"); return; }
  const r = redisCommands()!;
  // Register the demo once across all instances. An admin stop survives restarts.
  await r.eval("if redis.call('SET', KEYS[1], '1', 'NX') then redis.call('SADD', KEYS[2], 'demo'); return 1 else return 0 end",
    2, redisPrefix() + ":sim:initialized", activeKey());
  await reconcile();
  timer = setInterval(() => { void reconcile(); }, 4000);
  timer.unref();
}

export async function startManagedSimulator(id: string) {
  if (!redisEnabled()) { await startSimulator(id); return; }
  await redisCommands()!.sadd(activeKey(), id);
  await reconcile();
}

export async function stopManagedSimulator(id: string) {
  if (!redisEnabled()) { stopSimulator(id); return; }
  await redisCommands()!.srem(activeKey(), id);
  if (owned.has(id)) await relinquish(id);
}

export async function closeSimulators() {
  if (timer) clearInterval(timer);
  for (const id of [...owned]) await relinquish(id);
  if (!redisEnabled()) stopSimulator("demo");
}
