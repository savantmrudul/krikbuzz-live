import { useState } from "react";
import { api } from "../lib/api";

interface PredictionPanelProps {
  matchId: string;
  currentInnings: number;
  currentOver: number;
  overStarted: boolean;
  onPredict?: () => void;
}

const BUCKETS = [
  { value: "0-5", label: "0–5", emoji: "🛡️", desc: "Tight over" },
  { value: "6-10", label: "6–10", emoji: "⚡", desc: "Par over" },
  { value: "11+", label: "11+", emoji: "💥", desc: "Big over" },
];

export function PredictionPanel({ matchId, currentInnings, currentOver, overStarted, onPredict }: PredictionPanelProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastPredictedOver, setLastPredictedOver] = useState<number | null>(null);

  // currentOver is the zero-based index of the next unstarted over.
  const nextOver = currentOver;

  // Reset if over changed
  if (lastPredictedOver !== null && lastPredictedOver !== nextOver) {
    setSubmitted(false);
    setSelected(null);
    setError(null);
    setLastPredictedOver(null);
  }

  const handleSubmit = async () => {
    if (!selected) return;
    setLoading(true);
    setError(null);
    try {
      await api.post(`/api/matches/${matchId}/predictions`, {
        innings: currentInnings,
        over: nextOver,
        bucket: selected,
      });
      setSubmitted(true);
      setLastPredictedOver(nextOver);
      onPredict?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to submit prediction";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (overStarted) {
    return (
      <div className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-sm font-semibold text-white">🔮 Predict Next Over</span>
          <span className="text-xs bg-orange-900/40 text-orange-400 px-2 py-0.5 rounded-full">🔒 Locked</span>
        </div>
        <p className="text-xs text-[#5a8ab4]">Predictions lock when the over starts. Wait for the next over.</p>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-sm font-semibold text-white">🔮 Predict Next Over</span>
          <span className="text-xs bg-green-900/40 text-green-400 px-2 py-0.5 rounded-full">✓ Submitted</span>
        </div>
        <div className="bg-green-950/30 border border-green-500/30 rounded-xl p-3 text-center">
          <p className="text-sm text-green-400 font-medium">
            You predicted <strong>{selected}</strong> runs for Over {nextOver + 1}
          </p>
          <p className="text-xs text-[#5a8ab4] mt-1">Results after the over ends · 10pts exact · 3pts adjacent</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white">🔮 Predict Over {nextOver}</h3>
        <span className="text-xs text-[#5a8ab4]">10 pts · 3 pts adjacent</span>
      </div>
      <p className="text-xs text-[#5a8ab4] mb-3">How many runs in the next over?</p>

      <div className="grid grid-cols-3 gap-2 mb-3">
        {BUCKETS.map((b) => (
          <button
            key={b.value}
            onClick={() => setSelected(b.value)}
            className={`rounded-xl p-3 border text-center transition-all ${
              selected === b.value
                ? "border-[#60b4ff] bg-[#1a3a6e]/60 text-white"
                : "border-[#1a3a5f]/50 bg-[#0a1a2e]/50 text-[#7ba7d4] hover:border-[#2a5a9e]/60"
            }`}
            aria-pressed={selected === b.value}
          >
            <div className="text-lg">{b.emoji}</div>
            <div className="text-sm font-bold">{b.label}</div>
            <div className="text-xs opacity-70">{b.desc}</div>
          </button>
        ))}
      </div>

      {error && <p className="text-xs text-red-400 mb-2">{error}</p>}

      <button
        onClick={handleSubmit}
        disabled={!selected || loading}
        className="w-full py-2.5 rounded-xl bg-[#1a3a6e] text-white text-sm font-semibold disabled:opacity-40 hover:bg-[#2a4a8e] transition-colors"
        aria-label="Submit prediction"
      >
        {loading ? "Submitting..." : "Lock In Prediction"}
      </button>
    </div>
  );
}
