import "dotenv/config";
import express from "express";
import { createServer } from "http";
import cors from "cors";
import path from "path";
import { initWebSocket, deliverLocal, disconnectAll } from "./ws/hub";
import { initRedis, redisReady, closeRedis } from "./redis/bus";
import authRouter from "./routes/auth";
import matchesRouter from "./routes/matches";
import predictionsRouter from "./routes/predictions";
import chatRouter from "./routes/chat";
import askRouter from "./routes/ask";
import { prisma } from "./lib/prisma";
import { initializeSimulators, closeSimulators } from "./simulator/coordinator";

const app = express();
const httpServer = createServer(app);

app.use(cors({
  origin: process.env.FRONTEND_URL || "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
// Parse JSON bodies — also accept requests without Content-Type header
app.use(express.json({ type: ["application/json", "text/plain", "*/*"] }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/ready", (_req, res) => {
  res.status(redisReady() ? 200 : 503).json({ status: redisReady() ? "ready" : "unavailable" });
});

// Routes
app.use("/api/auth", authRouter);
app.use("/api/matches", matchesRouter);
// Sub-routers need explicit param passing in Express 5
app.use("/api/matches/:id/predictions", (req, res, next) => { req.params.id = req.params.id; next(); }, predictionsRouter);
app.use("/api/matches/:id/chat", (req, res, next) => { req.params.id = req.params.id; next(); }, chatRouter);
app.use("/api/matches/:id/ask", (req, res, next) => { req.params.id = req.params.id; next(); }, askRouter);

// Serve built frontend (for single-URL Railway deploy)
const FRONTEND_DIST = path.join(__dirname, "../../frontend/dist");
app.use(express.static(FRONTEND_DIST));

// API 404 — only for /api routes
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// SPA fallback — all non-API routes serve index.html
app.get("/{*path}", (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIST, "index.html"), (err) => {
    if (err) res.status(404).json({ error: "Not found" });
  });
});

// Native WebSocket server
initWebSocket(httpServer);

const PORT = parseInt(process.env.PORT || "4000");

async function main() {
  await initRedis(deliverLocal, disconnectAll);
  console.log(`🏏 KrikBuzz backend running on port ${PORT}`);

  try {
    await prisma.match.upsert({
      where: { id: "demo" },
      update: {},
      create: {
        id: "demo", title: "India vs Australia — T20 Showdown",
        team1: "India", team2: "Australia", status: "LIVE"
      }
    });
    await initializeSimulators();
    console.log("✅ Demo simulator started");
  } catch (err) {
    console.error("Failed to start demo simulator", err); throw err;
  }
  httpServer.listen(PORT);
}

void main().catch(err => { console.error("Startup failed", err); closeRedis(); void prisma.$disconnect(); process.exitCode = 1; });
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  disconnectAll();
  await closeSimulators();
  closeRedis();
  httpServer.close();
  await prisma.$disconnect();
}
process.on("SIGTERM", () => { void shutdown(); });
process.on("SIGINT", () => { void shutdown(); });

export default app;
