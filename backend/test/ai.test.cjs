const test = require("node:test");
const assert = require("node:assert/strict");
const ai = require("../dist/ai/gemini");

test("M6 uses ball data for commentary and only returns stored facts", async () => {
  const oldFetch = global.fetch;
  const oldKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-only";
  const prompts = [];
  let reply = "A boundary for Rohit.";
  global.fetch = async (_url, options) => {
    prompts.push(JSON.parse(options.body).messages[0].content);
    return { ok: true, json: async () => ({ choices: [{ message: { content: reply } }] }) };
  };
  try {
    const line = await ai.generateCommentary({
      batsmanName: "Rohit", bowlerName: "Starc", runs: 4, extras: 0,
      wicket: false, over: 2, ball: 3, totalRuns: 123, totalWickets: 2
    });
    assert.equal(line, reply);
    assert.match(prompts[0], /Rohit/);
    assert.doesNotMatch(prompts[0], /123/);
    const context = { scorecard: { "1": {
      runs: 12, wickets: 0, legalBalls: 6, runRate: 12,
      batsmen: { Rohit: { name: "Rohit", runs: 8, balls: 4 } },
      bowlers: { Starc: { name: "Starc", wickets: 0, runs: 12 } }
    } } };
    reply = "bat_1";
    assert.match(await ai.answerMatchQuestion("Who is the top scorer?", context), /Rohit, 8 runs off 4 balls/);
    reply = "constructor";
    assert.match(await ai.answerMatchQuestion("What is the weather?", context), /don't have/i);
    reply = "NONE";
    assert.match(await ai.answerMatchQuestion("What is the wind speed?", context), /don't have/i);
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = oldKey;
  }
});
