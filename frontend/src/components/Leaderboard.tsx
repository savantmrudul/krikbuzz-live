import { useEffect, useState, useCallback } from "react";
import { api } from "../lib/api";
import { getUser } from "../lib/api";

interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  score: number;
  correct: number;
  total: number;
}

interface LeaderboardProps {
  matchId: string;
  refreshTrigger?: number;
}

export function Leaderboard({ matchId, refreshTrigger }: LeaderboardProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const currentUser = getUser();

  const fetchLeaderboard = useCallback(async () => {
    try {
      const res = await api.get<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${matchId}/leaderboard`);
      setEntries(res.leaderboard);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard, refreshTrigger]);

  const getMedal = (rank: number) => {
    if (rank === 1) return "🥇";
    if (rank === 2) return "🥈";
    if (rank === 3) return "🥉";
    return `#${rank}`;
  };

  return (
    <div className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 overflow-hidden">
      <div className="px-4 py-3 border-b border-[#1a3a5f]/40 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">🏆 Prediction Leaderboard</h3>
        <span className="text-xs text-[#5a8ab4]">{entries.length} fans</span>
      </div>

      {loading && (
        <div className="p-4 text-center text-[#5a8ab4] text-xs animate-pulse">Loading...</div>
      )}

      {!loading && entries.length === 0 && (
        <div className="p-4 text-center text-[#5a8ab4] text-xs">
          No predictions yet. Be the first!
        </div>
      )}

      <div className="divide-y divide-[#1a2535]/60">
        {entries.slice(0, 10).map((entry) => {
          const isMe = entry.userId === currentUser?.id;
          return (
            <div
              key={entry.userId}
              className={`flex items-center gap-3 px-4 py-3 ${isMe ? "bg-[#1a3a6e]/20" : ""}`}
            >
              <span className="text-sm w-7 text-center flex-shrink-0">
                {getMedal(entry.rank)}
              </span>
              <div className="flex-1 min-w-0">
                <div className={`text-sm truncate ${isMe ? "text-[#60b4ff] font-semibold" : "text-white"}`}>
                  {entry.name} {isMe && <span className="text-xs">(you)</span>}
                </div>
                <div className="text-xs text-[#5a8ab4]">
                  {entry.correct}/{entry.total} correct
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <div className="text-sm font-bold text-[#60b4ff]">{entry.score}</div>
                <div className="text-xs text-[#5a8ab4]">pts</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
