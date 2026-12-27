
interface BallData {
  seq: number;
  innings: number;
  over: number;
  ball: number;
  runs: number;
  extras: number;
  extraType?: string | null;
  wicket: boolean;
  batsmanName: string;
  bowlerName: string;
  commentary: string;
}

interface ScorecardInnings {
  innings: number;
  runs: number;
  wickets: number;
  overs: number;
  legalBalls: number;
  runRate: number;
  extras: number;
  currentBatsmen: string[];
  currentBowler: string;
}

interface ScoreboardProps {
  match: { title: string; team1: string; team2: string; status: string };
  scorecard: Record<string, ScorecardInnings>;
  lastBall?: BallData | null;
  recentBalls: BallData[];
}

function BallBadge({ ball }: { ball: BallData }) {
  let cls = "ball-dot ";
  let label = String(ball.runs);
  if (ball.wicket) { cls += "ball-W"; label = "W"; }
  else if (ball.extraType) { cls += "ball-E"; label = ball.extraType === "wide" ? "Wd" : "Nb"; }
  else if (ball.runs === 6) cls += "ball-6";
  else if (ball.runs === 4) cls += "ball-4";
  else if (ball.runs === 0) cls += "ball-0";
  else cls += `ball-${ball.runs}`;
  return <div className={cls}>{label}</div>;
}

export function Scoreboard({ match, scorecard, lastBall, recentBalls }: ScoreboardProps) {
  const inn1 = scorecard["1"];
  const inn2 = scorecard["2"];
  const current = inn2 || inn1;

  const oversDisplay = current
    ? `${Math.floor(current.legalBalls / 6)}.${current.legalBalls % 6}`
    : "0.0";

  // Last 6 balls of the current over
  const currentOverBalls = recentBalls
    .filter((b) => b.innings === current?.innings && b.over === lastBall?.over)
    .slice(-6);

  return (
    <div className="match-scoreboard bg-gradient-to-br from-[#12352f] to-[#0b222b] rounded-2xl overflow-hidden shadow-xl border border-[#1a3a5f]/40">
      {/* Match title bar */}
      <div className="bg-gradient-to-r from-[#215543] to-[#12352f] px-4 py-3 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#91f4c8] uppercase tracking-widest">
          {match.status === "LIVE" ? "🔴 LIVE" : match.status === "COMPLETED" ? "✅ Completed" : "🕐 Upcoming"}
        </span>
        <span className="text-xs text-[#7ba7d4]">T20 International</span>
      </div>

      {/* Main score */}
      <div className="px-5 py-4">
        <h2 className="text-sm font-medium text-[#7ba7d4] mb-3">{match.title}</h2>

        {/* Innings scores */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {inn1 && (
            <div className={`rounded-xl p-3 ${!inn2 ? "bg-[#225943]/70 ring-1 ring-[#73edbb]/30" : "bg-[#1a2535]/60"}`}>
              <div className="text-xs text-[#7ba7d4] mb-1">{match.team1} {inn1 ? "1st" : ""}</div>
              <div key={inn1.runs + "/" + inn1.wickets} className="score-change text-2xl font-bold text-white">{inn1.runs}<span className="text-[#7ba7d4]">/{inn1.wickets}</span></div>
              <div className="text-xs text-[#5a8ab4] mt-1">{Math.floor(inn1.legalBalls / 6)}.{inn1.legalBalls % 6} ov · RR {inn1.runRate}</div>
            </div>
          )}
          {inn2 && (
            <div className="rounded-xl p-3 bg-[#225943]/70 ring-1 ring-[#73edbb]/30">
              <div className="text-xs text-[#7ba7d4] mb-1">{match.team2} 2nd</div>
              <div key={inn2.runs + "/" + inn2.wickets} className="score-change text-2xl font-bold text-white">{inn2.runs}<span className="text-[#7ba7d4]">/{inn2.wickets}</span></div>
              <div className="text-xs text-[#5a8ab4] mt-1">{Math.floor(inn2.legalBalls / 6)}.{inn2.legalBalls % 6} ov · RR {inn2.runRate}</div>
            </div>
          )}
          {!inn1 && (
            <div className="rounded-xl p-3 bg-[#1a2535]/40 col-span-2 text-center text-[#5a8ab4] text-sm">
              Match not started yet
            </div>
          )}
        </div>

        {/* Current over balls */}
        {current && lastBall && (
          <div className="mb-4">
            <div className="text-xs text-[#5a8ab4] mb-2">Over {lastBall.over + 1} · {oversDisplay} ov</div>
            <div className="flex gap-2 flex-wrap">
              {currentOverBalls.map((b) => (
                <BallBadge key={b.seq} ball={b} />
              ))}
              {currentOverBalls.length === 0 && (
                <span className="text-xs text-[#3a5a7a] italic">New over starting...</span>
              )}
            </div>
          </div>
        )}

        {/* Current players */}
        {current && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-[#1a2535]/60 rounded-lg p-2">
              <div className="text-[#5a8ab4] mb-1">🏏 Batting</div>
              {current.currentBatsmen.slice(0, 2).map((name, i) => (
                <div key={name} className={`truncate ${i === 0 ? "text-white font-medium" : "text-[#7ba7d4]"}`}>
                  {i === 0 ? "●" : "○"} {name}
                </div>
              ))}
            </div>
            <div className="bg-[#1a2535]/60 rounded-lg p-2">
              <div className="text-[#5a8ab4] mb-1">🎯 Bowling</div>
              <div className="text-white font-medium truncate">{current.currentBowler || "—"}</div>
            </div>
          </div>
        )}

        {/* Last ball commentary */}
        {lastBall && (
          <div className="mt-3 bg-[#0a1a2e] rounded-xl px-3 py-2 border-l-2 border-[#60b4ff]">
            <p className="text-xs text-[#c0d8f0] leading-relaxed">{lastBall.commentary}</p>
          </div>
        )}
      </div>
    </div>
  );
}
