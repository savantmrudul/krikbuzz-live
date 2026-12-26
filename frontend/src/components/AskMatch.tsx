import { useState, useEffect, useRef } from "react";
import { api, getUser } from "../lib/api";

interface AskMatchProps {
  matchId: string;
}

const SUGGESTIONS = [
  "Who is the top scorer?",
  "How many sixes have been hit?",
  "What is the current run rate?",
];

// SpeechRecognition — available in Chrome/Edge/Safari as prefixed or standard
interface ISpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  start(): void;
  stop(): void;
}
declare let SpeechRecognition: { new(): ISpeechRecognition } | undefined;
// eslint-disable-next-line @typescript-eslint/no-unused-vars
declare let webkitSpeechRecognition: { new(): ISpeechRecognition } | undefined;

function getSpeechRecognition(): (new () => ISpeechRecognition) | null {
  if (typeof window === "undefined") return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function AskMatch({ matchId }: AskMatchProps) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const recognitionRef = useRef<ISpeechRecognition | null>(null);
  const currentUser = getUser();

  // Detect SpeechRecognition support on mount
  useEffect(() => {
    setVoiceSupported(!!getSpeechRecognition());
  }, []);

  const ask = async (q?: string) => {
    const finalQ = (q || question).trim();
    if (!finalQ) return;
    setLoading(true);
    setError(null);
    setAnswer(null);
    try {
      const res = await api.post<{ answer: string }>(`/api/matches/${matchId}/ask`, { question: finalQ });
      setAnswer(res.answer);
      setHistory((prev) => [{ q: finalQ, a: res.answer }, ...prev].slice(0, 5));
      setQuestion("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to get answer");
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    const SR = getSpeechRecognition();
    if (!SR) return;

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const recognition = new SR();
    recognition.lang = "en-IN"; // Indian English — better for cricket terms
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0][0].transcript;
      setQuestion(transcript);
      // Auto-submit after voice input
      ask(transcript);
    };

    recognition.start();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") ask();
  };

  return (
    <div className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 overflow-hidden">
      <div className="px-4 py-3 border-b border-[#1a3a5f]/40">
        <h3 className="text-sm font-semibold text-white">🤖 Ask the Match</h3>
        <p className="text-xs text-[#5a8ab4] mt-0.5">
          AI answers from live match data only
          {voiceSupported && <span className="ml-1 text-[#3a5a7a]">· 🎤 voice enabled</span>}
        </p>
      </div>

      <div className="p-4">
        {/* Suggestion chips */}
        <div className="flex gap-2 flex-wrap mb-3">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => ask(s)}
              disabled={loading || !currentUser}
              className="text-xs bg-[#0a1a2e] border border-[#1a3a5f]/50 text-[#7ba7d4] rounded-full px-3 py-1 hover:border-[#60b4ff]/40 transition-colors disabled:opacity-40"
            >
              {s}
            </button>
          ))}
        </div>

        {!currentUser ? (
          <p className="text-xs text-[#5a8ab4] text-center py-2">Log in to ask questions</p>
        ) : (
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything about this match..."
              className="flex-1 bg-[#0a1a2e] border border-[#1a3a5f]/50 rounded-xl px-3 py-2 text-xs text-white placeholder-[#3a5a7a] outline-none focus:border-[#60b4ff]/50"
              aria-label="Ask a question about the match"
            />

            {/* Voice button — only shown when supported */}
            {voiceSupported && (
              <button
                onClick={toggleVoice}
                disabled={loading}
                title={listening ? "Stop listening" : "Ask with voice"}
                aria-label={listening ? "Stop voice input" : "Start voice input"}
                className={`rounded-xl px-3 py-2 text-sm flex-shrink-0 transition-all ${
                  listening
                    ? "bg-red-600/80 text-white animate-pulse"
                    : "bg-[#1a2535] text-[#7ba7d4] hover:bg-[#1a3a5f] hover:text-white border border-[#1a3a5f]/50"
                }`}
              >
                🎤
              </button>
            )}

            <button
              onClick={() => ask()}
              disabled={!question.trim() || loading}
              className="bg-[#1a3a6e] hover:bg-[#2a4a8e] disabled:opacity-40 text-white rounded-xl px-3 py-2 text-xs font-semibold transition-colors flex-shrink-0"
              aria-label="Ask question"
            >
              {loading ? "..." : "Ask"}
            </button>
          </div>
        )}

        {/* Voice listening indicator */}
        {listening && (
          <div className="flex items-center gap-2 mb-3 bg-red-950/30 border border-red-500/30 rounded-xl px-3 py-2">
            <span className="w-2 h-2 bg-red-400 rounded-full animate-pulse flex-shrink-0" />
            <span className="text-xs text-red-300">Listening… speak your question</span>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="bg-[#0a1a2e] rounded-xl p-3 text-xs text-[#5a8ab4] animate-pulse">
            Analyzing match data...
          </div>
        )}

        {/* Answer */}
        {answer && !loading && (
          <div className="bg-[#0a1a2e] border border-[#1a3a6e]/50 rounded-xl p-3 mb-3">
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="text-xs font-semibold text-[#60b4ff]">🤖 AI</span>
              <span className="text-xs text-[#3a5a7a]">from match data</span>
            </div>
            <p className="text-xs text-[#c0d8f0] leading-relaxed">{answer}</p>
          </div>
        )}

        {error && <p className="text-xs text-red-400 mt-1">{error}</p>}

        {/* History */}
        {history.length > 1 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-[#3a5a7a] font-medium">Recent questions</p>
            {history.slice(1).map((h, i) => (
              <div key={i} className="bg-[#0a1420]/60 rounded-xl p-2.5">
                <p className="text-xs text-[#5a8ab4] mb-1">Q: {h.q}</p>
                <p className="text-xs text-[#7ba7d4] leading-relaxed">{h.a}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
