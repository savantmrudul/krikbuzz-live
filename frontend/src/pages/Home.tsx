import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { getUser, clearToken } from "../lib/api";

interface Match {
  id: string;
  title: string;
  team1: string;
  team2: string;
  status: string;
  createdAt: string;
  _count?: { balls: number; chats: number };
}

export function Home() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const user = getUser();
  const navigate = useNavigate();

  useEffect(() => {
    api.get<{ matches: Match[] }>("/api/matches")
      .then((res) => setMatches(res.matches))
      .catch(() => setError("Failed to load matches"))
      .finally(() => setLoading(false));
  }, []);

  const statusBadge = (status: string) => {
    if (status === "LIVE") return <span className="text-xs font-bold text-red-400 bg-red-950/40 px-2 py-0.5 rounded-full animate-pulse">🔴 LIVE</span>;
    if (status === "COMPLETED") return <span className="text-xs text-green-400 bg-green-950/30 px-2 py-0.5 rounded-full">✅ Done</span>;
    return <span className="text-xs text-[#5a8ab4] bg-[#1a2535]/60 px-2 py-0.5 rounded-full">🕐 Soon</span>;
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-[#0a1420]/95 backdrop-blur-md border-b border-[#1a3a5f]/30">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">🏏</span>
            <span className="font-bold text-white text-lg">KrikBuzz</span>
            <span className="text-xs text-[#5a8ab4] hidden sm:block">Live</span>
          </div>
          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="text-xs text-[#7ba7d4] hidden sm:block">{user.name}</span>
                <button
                  onClick={() => { clearToken(); navigate("/auth"); }}
                  className="text-xs text-[#5a8ab4] hover:text-white px-3 py-1.5 rounded-lg border border-[#1a3a5f]/50 hover:border-[#2a5a9e]/60 transition-colors"
                >
                  Logout
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="text-xs text-white bg-[#1a3a6e] px-3 py-1.5 rounded-lg hover:bg-[#2a4a8e] transition-colors"
              >
                Log In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6">
        {/* Hero */}
        <div className="mb-6 text-center">
          <h2 className="text-xl font-bold text-white mb-1">Live Cricket Centre</h2>
          <p className="text-sm text-[#5a8ab4]">Real-time scores · AI commentary · Fan predictions</p>
        </div>

        {loading && (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 p-5 animate-pulse">
                <div className="h-4 bg-[#1a3a5f]/40 rounded w-3/4 mb-3" />
                <div className="h-6 bg-[#1a3a5f]/40 rounded w-1/2" />
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="bg-red-950/30 border border-red-500/30 rounded-2xl p-4 text-center">
            <p className="text-sm text-red-400">{error}</p>
          </div>
        )}

        {!loading && matches.length === 0 && !error && (
          <div className="text-center py-12 text-[#5a8ab4]">
            <div className="text-4xl mb-3">🏏</div>
            <p className="text-sm">No matches yet.</p>
          </div>
        )}

        <div className="space-y-3">
          {matches.map((match) => (
            <Link
              key={match.id}
              to={`/match/${match.id}`}
              className="block bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 p-5 hover:border-[#2a5a9e]/60 transition-all hover:shadow-lg group"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    {statusBadge(match.status)}
                    {match.id === "demo" && (
                      <span className="text-xs text-[#5a8ab4] bg-[#1a2535]/60 px-2 py-0.5 rounded-full">Demo</span>
                    )}
                  </div>
                  <h3 className="font-semibold text-white text-sm group-hover:text-[#60b4ff] transition-colors">
                    {match.title}
                  </h3>
                  <p className="text-xs text-[#5a8ab4] mt-1">
                    {match.team1} vs {match.team2}
                  </p>
                </div>
                <div className="text-right flex-shrink-0 text-xs text-[#5a8ab4]">
                  {match._count && (
                    <>
                      <div>{match._count.balls} balls</div>
                      <div>{match._count.chats} chats</div>
                    </>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
