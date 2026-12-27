import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { Activity, ArrowLeft, LayoutDashboard, MessageCircle, Sparkles, Target } from "lucide-react";
import { api, getUser, clearToken } from "../lib/api";
import { useSocket } from "../hooks/useSocket";
import { Scoreboard } from "../components/Scoreboard";
import { MatchOverview } from "../components/MatchOverview";
import { BallFeed } from "../components/BallFeed";
import { PredictionPanel } from "../components/PredictionPanel";
import { Leaderboard } from "../components/Leaderboard";
import { Chat } from "../components/Chat";
import { AskMatch } from "../components/AskMatch";

type TabId = "feed" | "predict" | "chat" | "ask";

function TabSymbol({ tab }: { tab: TabId }) {
  const Icon = { feed: LayoutDashboard, predict: Target, chat: MessageCircle, ask: Sparkles }[tab];
  return <Icon size={19} aria-hidden="true" />;
}

interface Ball {
  seq: number;
  cycle?: number;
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

interface MatchData {
  id: string;
  title: string;
  team1: string;
  team2: string;
  status: string;
  currentCycle?: number;
}

type ChatMessage = {
  id: string;
  text: string;
  createdAt: string;
  user: { id: string; name: string };
};

const TABS: { id: TabId; label: string; emoji: string }[] = [
  { id: "predict", label: "Predict", emoji: "🔮" },
  { id: "chat", label: "Chat", emoji: "💬" },
  { id: "ask", label: "Ask AI", emoji: "🤖" },
];

export function Match() {
  const { id } = useParams<{ id: string }>();
  const [match, setMatch] = useState<MatchData | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [scorecard, setScorecard] = useState<Record<string, ScorecardInnings>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("feed");
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const [connected, setConnected] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [cachedOnly, setCachedOnly] = useState(false);
  const [retry, setRetry] = useState(0);
  const [inningsSummary, setInningsSummary] = useState<string | null>(null);
  const [leaderboardRefresh, setLeaderboardRefresh] = useState(0);
  const [newChatMessage, setNewChatMessage] = useState<ChatMessage | null>(null);
  const lastSeqRef = useRef(0);
  const cycleRef = useRef(0);
  const user = getUser();

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, []);

  // Online/offline detection
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
  }, []);

  // Persist scorecard + last 20 balls to localStorage for offline access
  useEffect(() => {
    if (!id || !match || cachedOnly || balls.length === 0) return;
    try {
      const cache = { matchId: id, match, scorecard, balls: balls.slice(-20), ts: Date.now() };
      localStorage.setItem(`krikbuzz_cache_${id}`, JSON.stringify(cache));
    } catch { /* storage full — ignore */ }
  }, [id, match, scorecard, balls, cachedOnly]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    let cancelled = false;
    setError(null);
    setCachedOnly(false);
    lastSeqRef.current = 0;
    const restoreCache = () => {
      try {
        const raw = localStorage.getItem("krikbuzz_cache_" + id);
        if (!raw) return false;
        const cache = JSON.parse(raw) as { matchId: string; match?: MatchData; scorecard: Record<string, ScorecardInnings>; balls: Ball[] };
        if (cache.matchId !== id || !cache.match || !cache.scorecard || !Array.isArray(cache.balls)) return false;
        cycleRef.current = cache.match.currentCycle ?? 0;
        setMatch(cache.match); setScorecard(cache.scorecard); setBalls(cache.balls);
        lastSeqRef.current = cache.balls.at(-1)?.seq ?? 0;
        setCachedOnly(true);
        return true;
      } catch { return false; }
    }
    const load = async () => {
      try {
        if (!isOnline) throw new Error("Offline");
        const result = await api.get<{ match: MatchData; scorecard: Record<string, ScorecardInnings>; latestSeq: number }>("/api/matches/" + id);
        const cycle = result.match.currentCycle ?? 0;
        const feed = await api.get<{ balls: Ball[] }>("/api/matches/" + id + "/balls?since=0&cycle=" + cycle);
        if (cancelled) return;
        cycleRef.current = cycle;
        setMatch(result.match);
        setScorecard(result.scorecard);
        const sorted = [...feed.balls].sort((a, b) => a.seq - b.seq);
        setBalls(sorted);
        lastSeqRef.current = sorted.at(-1)?.seq ?? result.latestSeq ?? 0;
      } catch { if (!cancelled && !restoreCache()) setError(isOnline ? "Failed to load match" : "No cached match available offline"); }
      finally { if (!cancelled) setLoading(false); }
    };
    void load();
    return () => { cancelled = true; };
  }, [id, isOnline, retry]);

  useEffect(() => {
    if (!cachedOnly || !isOnline) return;
    const timer = setTimeout(() => setRetry(n => n + 1), 15000);
    return () => clearTimeout(timer);
  }, [cachedOnly, isOnline, retry]);

  const computeClientScorecard = useCallback((allBalls: Ball[]) => {
    const sc: Record<string, ScorecardInnings> = {};
    for (const b of allBalls) {
      const key = String(b.innings);
      if (!sc[key]) {
        sc[key] = { innings: b.innings, runs: 0, wickets: 0, overs: 0, legalBalls: 0, runRate: 0, extras: 0, currentBatsmen: [], currentBowler: "" };
      }
      const inn = sc[key];
      const isLegal = !b.extraType || (b.extraType !== "wide" && b.extraType !== "no-ball");
      inn.runs += b.runs + b.extras;
      inn.extras += b.extras;
      if (isLegal) inn.legalBalls++;
      if (b.wicket) inn.wickets++;
      inn.overs = Math.floor(inn.legalBalls / 6) + (inn.legalBalls % 6) / 10;
      const ov = Math.floor(inn.legalBalls / 6) + (inn.legalBalls % 6) / 6;
      inn.runRate = ov > 0 ? parseFloat((inn.runs / ov).toFixed(2)) : 0;
      inn.currentBowler = b.bowlerName;
      if (!inn.currentBatsmen.includes(b.batsmanName)) {
        inn.currentBatsmen = [b.batsmanName, ...inn.currentBatsmen.filter((x) => x !== b.batsmanName)].slice(0, 2);
      }
    }
    return sc;
  }, []);

  const handleBall = useCallback((data: Record<string, unknown>) => {
    const ball = data as unknown as Ball;
    if (!ball.seq) return;
    if (data._commentaryUpdate) {
      setBalls(prev => prev.map(b => b.seq === ball.seq ? { ...b, commentary: ball.commentary } : b));
      return;
    }
    if ((ball.cycle ?? 0) < cycleRef.current) return;
    if ((ball.cycle ?? 0) > cycleRef.current) {
      cycleRef.current = ball.cycle!;
      setMatch(prev => prev ? { ...prev, currentCycle: ball.cycle } : prev);
    }
    lastSeqRef.current = Math.max(lastSeqRef.current, ball.seq);
    setBalls((prev) => {
      prev = prev.filter(b => (b.cycle ?? 0) === cycleRef.current);
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      const next = [...prev, ball].sort((a, b) => a.seq - b.seq);
      lastSeqRef.current = next[next.length - 1].seq;
      setScorecard(computeClientScorecard(next));
      return next;
    });
  }, [computeClientScorecard]);

  const handleChat = useCallback((data: Record<string, unknown>) => {
    setNewChatMessage(data as unknown as ChatMessage);
  }, []);

  const handleConnected = useCallback((data: Record<string, unknown>) => {
    setConnected(true);
    console.log("WS connected", data);
  }, []);

  const handleInningsSummary = useCallback((data: Record<string, unknown>) => {
    setInningsSummary(data.summary as string);
  }, []);

  const handleLeaderboardUpdate = useCallback(() => {
    setLeaderboardRefresh((n) => n + 1);
  }, []);

  useSocket(!loading && !error && !cachedOnly ? id || null : null, lastSeqRef.current, {
    onBall: handleBall,
    onChat: handleChat,
    onConnected: handleConnected,
    onInningsSummary: handleInningsSummary,
    onLeaderboardUpdate: handleLeaderboardUpdate,
    onDisconnected: () => setConnected(false),
    onReset: (data) => {
      if (typeof data.cycle === "number" && data.cycle > cycleRef.current) {
        cycleRef.current = data.cycle;
        setMatch(prev => prev ? { ...prev, currentCycle: Number(data.cycle) } : prev);
        setBalls([]); setScorecard({}); setInningsSummary(null);
      }
    },
  });

  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const currentInnings = lastBall?.innings || 1;
  const currentOver = lastBall ? lastBall.over + 1 : 0;
  const overStarted = false;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-3 animate-bounce">🏏</div>
          <p className="text-sm text-[#5a8ab4]">Loading match...</p>
        </div>
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <p role="alert" className="text-red-400 text-sm mb-3">{error || "Match not found"}</p>
          <Link to="/" className="text-xs text-[#60b4ff] underline">← Back to matches</Link>
        </div>
      </div>
    );
  }

  const rightPanel = (
    <div className="flex flex-col h-full">
      {/* Tab bar */}
      <div className="match-tabs flex border-b border-[#1a3a5f]/40 bg-[#0d1f33]" role="tablist" aria-label="Match sections">
        {[{ id: "feed" as const, label: "Overview", emoji: "🏟️" }, ...TABS].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`match-tab flex-1 py-3 text-xs font-medium transition-all flex flex-col items-center gap-0.5 ${
              activeTab === tab.id
                ? "text-[#60b4ff] border-b-2 border-[#60b4ff] bg-[#1a3a6e]/20"
                : "text-[#5a8ab4] hover:text-white"
            }`}
          >
            <TabSymbol tab={tab.id} />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "feed" && <MatchOverview title={match.title} status={match.status} score={scorecard["2"] || scorecard["1"]} lastBall={lastBall} onSelect={setActiveTab} />}
        {activeTab === "predict" && (
          <div className="p-4 space-y-4">
            {user ? (
              <PredictionPanel
                matchId={id!}
                currentInnings={currentInnings}
                currentOver={currentOver}
                overStarted={overStarted}
                onPredict={() => setLeaderboardRefresh((n) => n + 1)}
              />
            ) : (
              <div className="text-center py-6">
                <p className="text-sm text-[#5a8ab4] mb-3">Log in to predict and earn points</p>
                <Link to="/auth" className="text-sm text-[#60b4ff] underline">Log in</Link>
              </div>
            )}
            <Leaderboard matchId={id!} refreshTrigger={leaderboardRefresh} />
          </div>
        )}
        {activeTab === "chat" && (
          <Chat matchId={id!} newMessage={newChatMessage} />
        )}
        {activeTab === "ask" && (
          <div className="p-4">
            <AskMatch matchId={id!} />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="match-screen min-h-screen flex flex-col">
      {/* ── Top header ── */}
      <header className="match-header sticky top-0 z-20 backdrop-blur-md border-b">
        <div className="max-w-screen-xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link to="/" className="match-back" aria-label="Back to home"><ArrowLeft size={18} /></Link>
          <span className="match-brand-mark" aria-hidden="true"><Activity size={18} /></span>
          <div className="flex-1 min-w-0">
            <span className="font-semibold text-white text-sm truncate block">{match.team1} vs {match.team2}</span>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <div
              className={`w-2 h-2 rounded-full flex-shrink-0 ${connected ? "bg-green-400 animate-pulse" : "bg-[#5a8ab4]"}`}
              aria-label={connected ? "Connected" : "Connecting"}
            />
            {user ? (
              <button
                onClick={() => { clearToken(); window.location.reload(); }}
                className="text-xs text-[#5a8ab4] hidden sm:block hover:text-white"
              >
                {user.name}
              </button>
            ) : (
              <Link to="/auth" className="text-xs text-[#60b4ff]">Log in</Link>
            )}
          </div>
        </div>
      </header>

      {/* Offline banner */}
      {(!isOnline || cachedOnly) && (
        <div className="max-w-screen-xl mx-auto w-full px-4 pt-3">
          <div role="status" className="bg-yellow-950/40 border border-yellow-500/40 rounded-2xl px-4 py-2.5 flex items-center gap-2">
            <span className="text-sm flex-shrink-0">📵</span>
            <p className="text-xs text-yellow-300 font-medium">Showing cached scorecard until the connection returns</p>
          </div>
        </div>
      )}

      {/* ── Innings summary banner ── */}
      {inningsSummary && (
        <div className="max-w-screen-xl mx-auto w-full px-4 pt-3">
          <div className="bg-gradient-to-r from-[#1a4a2e]/60 to-[#0d2137]/60 border border-green-500/30 rounded-2xl p-3 flex items-start gap-2">
            <span className="text-lg flex-shrink-0">📊</span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-green-400 mb-0.5">Innings Summary</p>
              <p className="text-xs text-[#c0d8f0] leading-relaxed">{inningsSummary}</p>
            </div>
            <button onClick={() => setInningsSummary(null)} className="text-[#5a8ab4] text-xs flex-shrink-0 hover:text-white">✕</button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          MOBILE layout  (< lg)
          Sticky scoreboard → scrollable feed → bottom tab bar
      ══════════════════════════════════════════ */}
      {!isDesktop && <div className="lg:hidden flex flex-col flex-1">

        {/* Sticky scoreboard on mobile */}
        <div className="sticky top-[49px] z-10 px-3 pt-3 pb-2 bg-[#0f1923]">
          <Scoreboard match={match} scorecard={scorecard} lastBall={lastBall} recentBalls={balls} />
        </div>

        {/* Scrollable content area */}
        <div className="flex-1 overflow-y-auto px-3 pb-20">
        {activeTab === "predict" && (
            <div className="space-y-4 py-3">
              {user ? (
                <PredictionPanel
                  matchId={id!}
                  currentInnings={currentInnings}
                  currentOver={currentOver}
                  overStarted={overStarted}
                  onPredict={() => setLeaderboardRefresh((n) => n + 1)}
                />
              ) : (
                <div className="text-center py-6">
                  <p className="text-sm text-[#5a8ab4] mb-3">Log in to predict and earn points</p>
                  <Link to="/auth" className="text-sm text-[#60b4ff] underline">Log in</Link>
                </div>
              )}
              <Leaderboard matchId={id!} refreshTrigger={leaderboardRefresh} />
            </div>
          )}
          {activeTab === "chat" && (
            <div className="py-3">
              <Chat matchId={id!} newMessage={newChatMessage} />
            </div>
          )}
          {activeTab === "ask" && (
            <div className="py-3">
              <AskMatch matchId={id!} />
            </div>
          )}
          {/* Feed tab — always rendered below on mobile as the default "home" scroll */}
          <div className={activeTab === "feed" ? "py-3" : "hidden"}>
            <BallFeed balls={balls} loading={loading} />
          </div>
        </div>

        {/* Bottom tab bar — fixed to bottom on mobile */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-20 bg-[#0a1420]/98 backdrop-blur-md border-t border-[#1a3a5f]/40 flex"
          role="tablist"
          aria-label="Match sections"
        >
          {[{ id: "feed" as const, label: "Feed", emoji: "📋" }, ...TABS].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabId)}
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`flex-1 py-2.5 flex flex-col items-center gap-0.5 text-xs font-medium transition-colors ${
                activeTab === tab.id ? "text-[#60b4ff]" : "text-[#5a8ab4]"
              }`}
            >
              <TabSymbol tab={tab.id} />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
      </div>}


      {/* ══════════════════════════════════════════
          DESKTOP layout  (lg+)
          Left column: Scoreboard + Ball Feed
          Right column: Tabbed panel (Predict / Chat / Ask)
      ══════════════════════════════════════════ */}
      {isDesktop && <div className="hidden lg:flex flex-1 max-w-screen-xl mx-auto w-full px-4 py-4 gap-4 items-start">

        {/* Left column */}
        <div className="flex flex-col gap-4 w-[420px] flex-shrink-0">
          {/* Scoreboard — sticky on desktop scroll */}
          <div className="sticky top-[61px]">
            <Scoreboard match={match} scorecard={scorecard} lastBall={lastBall} recentBalls={balls} />
          </div>
          {/* Ball-by-ball feed below scoreboard */}
          <BallFeed balls={balls} loading={loading} />
        </div>

        {/* Right column — tabbed panel */}
        <div className="match-side-panel flex-1 min-w-0 bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 overflow-hidden sticky top-[61px]" style={{ maxHeight: "calc(100vh - 77px)" }}>
          {rightPanel}
        </div>
      </div>}
    </div>
  );
}
