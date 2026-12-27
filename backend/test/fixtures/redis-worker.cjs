const http = require("node:http");
const prismaPath = require.resolve("../../dist/lib/prisma");
require.cache[prismaPath] = {
  id: prismaPath, filename: prismaPath, loaded: true,
  exports: { prisma: { ball: { findMany: async () => [] } } }
};
const simPath = require.resolve("../../dist/simulator/ballSimulator");
require.cache[simPath] = {
  id: simPath, filename: simPath, loaded: true,
  exports: {
    startSimulator: async id => { process.send({ type: "started", id }); },
    stopSimulator: id => { process.send({ type: "stopped", id }); }
  }
};
const { initRedis, closeRedis } = require("../../dist/redis/bus");
const { initWebSocket, deliverLocal, disconnectAll, emitBall } = require("../../dist/ws/hub");
const { consumeChatSlot } = require("../../dist/middleware/rateLimit");
const { initializeSimulators, closeSimulators } = require("../../dist/simulator/coordinator");
(async () => {
  await initRedis(deliverLocal, disconnectAll);
  const server = http.createServer();
  initWebSocket(server);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  await initializeSimulators();
  process.send({ type: "ready", port: server.address().port });
  process.on("message", async msg => {
    if (msg.type === "slot") {
      const result = await consumeChatSlot("fan", "demo");
      process.send({ type: "slot", result });
    }
    if (msg.type === "emit") {
      const ok = await emitBall("demo", msg.payload);
      process.send({ type: "published", ok });
    }
    if (msg.type === "shutdown") {
      disconnectAll(); await closeSimulators(); closeRedis(); server.close(); process.exit(0);
    }
  });
})().catch(err => { console.error(err); process.exit(1); });
