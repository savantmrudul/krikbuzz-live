/**
 * AI provider module — supports both Gemini (AIzaSy... keys) and Groq (gsk_... keys).
 *
 * Key detection:
 *   GROQ_API_KEY set  → use Groq llama-3.1-8b-instant  (fast, free tier)
 *   GEMINI_API_KEY starts with AIzaSy → use @google/generative-ai SDK
 *   GEMINI_API_KEY starts with AQ.    → use raw fetch with x-goog-api-key header
 *   Neither works                     → deterministic fallback templates
 */

// ─── Groq (OpenAI-compatible) ────────────────────────────────────────────────

// Models in preference order — qwen works reliably; gpt-oss models return empty
const GROQ_MODELS = ["qwen/qwen3.8-27b", "openai/gpt-oss-20b", "openai/gpt-oss-120b"];

async function groqGenerate(prompt: string): Promise<string> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("No GROQ_API_KEY");

  for (const model of GROQ_MODELS) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 256,
        temperature: 0.7,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error(`[Groq] ${model} error ${res.status}: ${err.slice(0, 100)}`);
      continue;
    }

    const data = await res.json() as { choices: Array<{ message: { content: string } }> };
    const content = data.choices[0]?.message?.content?.trim();
    if (content) return content; // non-empty — use it
    // empty content means model is a reasoning model that streams only — try next
    console.warn(`[Groq] ${model} returned empty content, trying next model`);
  }

  throw new Error("All Groq models returned empty or failed");
}

// ─── Gemini raw fetch (works for both AIzaSy and AQ. keys) ───────────────────

async function geminiGenerate(prompt: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("No GEMINI_API_KEY");

  // Try gemini-2.0-flash first, fall back to gemini-1.5-flash
  for (const model of ["gemini-2.0-flash", "gemini-1.5-flash"]) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 256 },
        }),
      }
    );

    if (res.status === 404) continue; // try next model

    if (!res.ok) {
      const err = await res.json() as { error?: { message?: string; reason?: string } };
      throw new Error(`Gemini ${model} error ${res.status}: ${err?.error?.message || JSON.stringify(err)}`);
    }

    const data = await res.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Empty Gemini response");
    return text.trim();
  }
  throw new Error("All Gemini models failed");
}

// ─── Unified generate — tries Groq first, then Gemini, then throws ───────────

async function generate(prompt: string): Promise<string> {
  // Prefer Groq if key is available (works reliably with gsk_ keys)
  if (process.env.GROQ_API_KEY) {
    return groqGenerate(prompt);
  }
  // Fall back to Gemini
  if (process.env.GEMINI_API_KEY) {
    return geminiGenerate(prompt);
  }
  throw new Error("No AI provider configured");
}

// ─── Exported functions ───────────────────────────────────────────────────────

export async function generateCommentary(
  ballData: {
    batsmanName: string;
    bowlerName: string;
    runs: number;
    extras: number;
    extraType?: string | null;
    wicket: boolean;
    wicketType?: string | null;
    over: number;
    ball: number;
    totalRuns: number;
    totalWickets: number;
  },
  hasConnectedClients: boolean = true
): Promise<string> {
  // Don't call LLM when nobody is watching — saves quota
  if (!hasConnectedClients) {
    return deterministicCommentary(ballData);
  }

  try {
    const prompt = `You are a cricket commentary writer. Write ONE short vivid commentary line (max 20 words) for this delivery. Use ONLY the data below, never invent stats.

Batsman: ${ballData.batsmanName} | Bowler: ${ballData.bowlerName}
Runs: ${ballData.runs} | Extras: ${ballData.extras}${ballData.extraType ? ` (${ballData.extraType})` : ""}
Wicket: ${ballData.wicket ? `Yes — ${ballData.wicketType}` : "No"}
Over: ${ballData.over}.${ballData.ball} | Score: ${ballData.totalRuns}/${ballData.totalWickets}

Reply with ONLY the commentary line, no quotes, no extra text.`;

    const text = await generate(prompt);
    return text;
  } catch (err) {
    console.error("[AI commentary error]", (err as Error).message);
    return deterministicCommentary(ballData);
  }
}

function deterministicCommentary(ballData: {
  batsmanName: string;
  bowlerName: string;
  runs: number;
  wicket: boolean;
  wicketType?: string | null;
  extraType?: string | null;
}): string {
  if (ballData.wicket) return `${ballData.batsmanName} is out! ${ballData.wicketType || "Dismissed"}.`;
  if (ballData.extraType === "wide") return `Wide ball from ${ballData.bowlerName}.`;
  if (ballData.extraType === "no-ball") return `No ball! Free hit incoming.`;
  if (ballData.runs === 6) return `SIX! ${ballData.batsmanName} launches it into the stands!`;
  if (ballData.runs === 4) return `FOUR! ${ballData.batsmanName} finds the boundary!`;
  if (ballData.runs === 3) return `Three runs! Good running between the wickets.`;
  if (ballData.runs === 2) return `Two runs, quick between the wickets.`;
  if (ballData.runs === 1) return `Single taken by ${ballData.batsmanName}.`;
  return `Dot ball. ${ballData.bowlerName} beats the bat.`;
}

export async function moderateChat(text: string): Promise<{ ok: boolean; reason?: string }> {
  try {
    const prompt = `You are a cricket fan chat moderator. Analyze this chat message and respond with JSON only.

Message: "${text}"

Rules: Block hate speech, death threats, severe abuse, explicit content. Allow passionate cricket talk, mild frustration, team banter.

Respond ONLY with valid JSON: {"ok": true} or {"ok": false, "reason": "brief reason"}`;

    const raw = await generate(prompt);
    const cleaned = raw.replace(/```json|```/g, "").trim();
    // Extract JSON even if model adds extra text
    const match = cleaned.match(/\{[^}]+\}/);
    if (!match) return { ok: true };
    return JSON.parse(match[0]);
  } catch (err) {
    console.error("[AI moderation error]", (err as Error).message);
    return { ok: true }; // fail open
  }
}

export async function answerMatchQuestion(
  question: string,
  matchContext: {
    matchTitle: string;
    team1: string;
    team2: string;
    scorecard: Record<string, unknown>;
    topBatsmen: Array<{ name: string; runs: number; balls: number }>;
    topBowlers: Array<{ name: string; wickets: number; runs: number; overs: number }>;
    totalBalls: number;
    lastBalls: Array<{ over: number; ball: number; runs: number; wicket: boolean; batsmanName: string; commentary: string }>;
  }
): Promise<string> {
  try {
    const batsmen = matchContext.topBatsmen
      .map((b) => `${b.name}: ${b.runs} runs off ${b.balls} balls`)
      .join(", ") || "No batting data yet";

    const bowlers = matchContext.topBowlers
      .map((b) => `${b.name}: ${b.wickets}wkts/${b.runs}runs in ${b.overs}ov`)
      .join(", ") || "No bowling data yet";

    const prompt = `You are a cricket analyst for a live match. Answer the fan question using ONLY the stats below. If the stats don't contain the answer, say exactly: "I don't have that information from the current match data."

MATCH: ${matchContext.matchTitle}
TOTAL BALLS BOWLED: ${matchContext.totalBalls}

TOP BATSMEN: ${batsmen}
TOP BOWLERS: ${bowlers}

RECENT DELIVERIES:
${matchContext.lastBalls.slice(-5).map((b) =>
  `Over ${b.over}.${b.ball}: ${b.runs}r${b.wicket ? " WICKET" : ""} — ${b.commentary}`
).join("\n")}

FAN QUESTION: ${question}

Rules: Answer in 2-3 sentences. Only cite numbers from the data above. Never invent any statistic. If you cannot answer from the data, refuse clearly.`;

    const answer = await generate(prompt);
    return answer;
  } catch (err) {
    console.error("[AI ask error]", (err as Error).message);
    // Return a data-grounded fallback using the context directly
    const top = matchContext.topBatsmen[0];
    if (top && matchContext.totalBalls > 0) {
      // Simple keyword check — refuse clearly for obviously unanswerable questions
      const q = question.toLowerCase();
      const cricketKeywords = ["score", "runs", "wicket", "over", "batsman", "bowler", "batting", "bowling", "innings", "century", "fifty", "four", "six", "top scorer"];
      const isAboutMatch = cricketKeywords.some(k => q.includes(k));
      if (!isAboutMatch) {
        return "I don't have that information from the current match data.";
      }
      return `The match has seen ${matchContext.totalBalls} deliveries. ${top.name} leads with ${top.runs} runs off ${top.balls} balls.`;
    }
    return "Match data is loading. Please try again shortly.";
  }
}

export async function generateInningsSummary(inningsData: {
  innings: number;
  runs: number;
  wickets: number;
  overs: number;
  team: string;
  topBatsman: { name: string; runs: number; balls: number };
  topBowler: { name: string; wickets: number; runs: number };
  highlights: Array<{ over: number; ball: number; event: string; player: string }>;
}): Promise<string> {
  try {
    const prompt = `Write a 3-sentence innings summary using ONLY this data:

Team: ${inningsData.team} | Score: ${inningsData.runs}/${inningsData.wickets} in ${inningsData.overs} overs
Top bat: ${inningsData.topBatsman.name} — ${inningsData.topBatsman.runs} off ${inningsData.topBatsman.balls} balls
Top bowl: ${inningsData.topBowler.name} — ${inningsData.topBowler.wickets}wkts/${inningsData.topBowler.runs}runs
Highlights: ${inningsData.highlights.map((h) => `${h.player} ${h.event} at ${h.over}.${h.ball}`).join(", ")}

Write exactly 3 sentences. Only use the data above.`;

    return await generate(prompt);
  } catch {
    return `${inningsData.team} scored ${inningsData.runs}/${inningsData.wickets} in ${inningsData.overs} overs. ${inningsData.topBatsman.name} top-scored with ${inningsData.topBatsman.runs} runs. ${inningsData.topBowler.name} was the pick of the bowlers with ${inningsData.topBowler.wickets} wickets.`;
  }
}
