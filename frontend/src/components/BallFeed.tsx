import { useEffect, useRef } from "react";

interface Ball {
  seq: number;
  innings: number;
  over: number;
  ball: number;
  runs: number;
  extras: number;
  extraType?: string | null;
  wicket: boolean;
  wicketType?: string | null;
  batsmanName: string;
  bowlerName: string;
  commentary: string;
  createdAt: string;
}

interface BallFeedProps {
  balls: Ball[];
  loading: boolean;
}

function getBallColor(ball: Ball): string {
  if (ball.wicket) return "border-red-500/50 bg-red-950/30";
  if (ball.runs === 6) return "border-purple-500/50 bg-purple-950/30";
  if (ball.runs === 4) return "border-blue-500/50 bg-blue-950/30";
  if (ball.extraType) return "border-yellow-500/40 bg-yellow-950/20";
  return "border-[#1a3a5f]/50 bg-[#0d1f33]/50";
}

function BallBadge({ ball }: { ball: Ball }) {
  let cls = "ball-dot flex-shrink-0 ";
  let label = String(ball.runs + ball.extras);
  if (ball.wicket) { cls += "ball-W"; label = "W"; }
  else if (ball.extraType === "wide") { cls += "ball-E"; label = "Wd"; }
  else if (ball.extraType === "no-ball") { cls += "ball-E"; label = "Nb"; }
  else if (ball.runs === 6) cls += "ball-6";
  else if (ball.runs === 4) cls += "ball-4";
  else if (ball.runs === 0) cls += "ball-0";
  else cls += `ball-${Math.min(ball.runs, 3)}`;
  return <div className={cls} aria-label={`${label} runs`}>{label}</div>;
}

export function BallFeed({ balls, loading }: BallFeedProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const userScrolledRef = useRef(false);

  useEffect(() => {
    if (!userScrolledRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [balls.length]);

  const handleScroll = () => {
    if (!containerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    userScrolledRef.current = scrollTop + clientHeight < scrollHeight - 100;
  };

  const displayBalls = [...balls].reverse();

  return (
    <div className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 overflow-hidden">
      <div className="px-4 py-3 border-b border-[#1a3a5f]/40 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Ball by Ball</h3>
        <span className="text-xs text-[#5a8ab4]">{balls.length} deliveries</span>
      </div>

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="overflow-y-auto"
        style={{ maxHeight: "400px" }}
        role="log"
        aria-label="Ball by ball commentary"
        aria-live="polite"
      >
        {loading && balls.length === 0 && (
          <div className="p-6 text-center text-[#5a8ab4] text-sm">
            <div className="animate-pulse">Loading deliveries...</div>
          </div>
        )}

        {!loading && balls.length === 0 && (
          <div className="p-6 text-center text-[#5a8ab4] text-sm">
            No deliveries yet. Match starts soon.
          </div>
        )}

        <div className="p-3 space-y-2">
          {displayBalls.map((ball) => (
            <div
              key={ball.seq}
              className={`rounded-xl p-3 border ${getBallColor(ball)} flex gap-3 items-start`}
            >
              <BallBadge ball={ball} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-medium text-[#60b4ff]">
                    {ball.over + 1}.{ball.ball}
                  </span>
                  <span className="text-xs text-[#5a8ab4] truncate">
                    {ball.batsmanName} vs {ball.bowlerName}
                  </span>
                  {ball.wicket && (
                    <span className="ml-auto text-xs font-bold text-red-400 flex-shrink-0">
                      OUT! {ball.wicketType}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#c0d8f0] leading-relaxed">{ball.commentary}</p>
              </div>
            </div>
          ))}
        </div>
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
