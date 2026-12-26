import React, { useState, useEffect, useRef } from "react";
import { api } from "../lib/api";
import { getUser } from "../lib/api";

interface ChatMessage {
  id: string;
  text: string;
  createdAt: string;
  user: { id: string; name: string };
}

interface ChatProps {
  matchId: string;
  newMessage?: ChatMessage | null;
}

export function Chat({ matchId, newMessage }: ChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const currentUser = getUser();

  useEffect(() => {
    setLoading(true);
    api.get<{ chats: ChatMessage[] }>(`/api/matches/${matchId}/chat`)
      .then((res) => setMessages(res.chats))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [matchId]);

  useEffect(() => {
    if (newMessage) {
      setMessages((prev) => {
        if (prev.some((m) => m.id === newMessage.id)) return prev;
        return [...prev, newMessage];
      });
    }
  }, [newMessage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await api.post(`/api/matches/${matchId}/chat`, { text: text.trim() });
      setText("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to send";
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const getInitials = (name: string) =>
    name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  const getColor = (userId: string) => {
    const colors = ["#1a3a6e", "#2a1a6e", "#1a4a2e", "#4a2a1e", "#1a3a4a"];
    const idx = userId.charCodeAt(0) % colors.length;
    return colors[idx];
  };

  return (
    <div className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 overflow-hidden flex flex-col" style={{ height: "380px" }}>
      <div className="px-4 py-3 border-b border-[#1a3a5f]/40 flex-shrink-0">
        <h3 className="text-sm font-semibold text-white">💬 Fan Chat</h3>
        <p className="text-xs text-[#5a8ab4] mt-0.5">Rate limited · AI moderated</p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2" role="log" aria-label="Fan chat messages" aria-live="polite">
        {loading && <div className="text-xs text-[#5a8ab4] text-center animate-pulse">Loading chat...</div>}
        {!loading && messages.length === 0 && (
          <div className="text-xs text-[#5a8ab4] text-center py-4">No messages yet. Start the chat!</div>
        )}
        {messages.map((msg) => {
          const isMe = msg.user.id === currentUser?.id;
          return (
            <div key={msg.id} className={`flex gap-2 ${isMe ? "flex-row-reverse" : ""}`}>
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 text-white"
                style={{ background: getColor(msg.user.id) }}
                aria-hidden="true"
              >
                {getInitials(msg.user.name)}
              </div>
              <div className={`max-w-[75%] ${isMe ? "items-end" : "items-start"} flex flex-col`}>
                {!isMe && <span className="text-xs text-[#5a8ab4] mb-0.5">{msg.user.name}</span>}
                <div
                  className={`rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                    isMe
                      ? "bg-[#1a3a6e] text-white rounded-tr-sm"
                      : "bg-[#1a2535] text-[#c0d8f0] rounded-tl-sm"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#1a2535]/60 p-3 flex-shrink-0">
        {error && <p className="text-xs text-red-400 mb-1.5">{error}</p>}
        {!currentUser ? (
          <p className="text-xs text-[#5a8ab4] text-center">Log in to chat</p>
        ) : (
          <div className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Cheer for your team..."
              maxLength={300}
              className="flex-1 bg-[#0a1a2e] border border-[#1a3a5f]/50 rounded-xl px-3 py-2 text-xs text-white placeholder-[#3a5a7a] outline-none focus:border-[#60b4ff]/50"
              aria-label="Chat message"
            />
            <button
              onClick={send}
              disabled={!text.trim() || sending}
              className="bg-[#1a3a6e] hover:bg-[#2a4a8e] disabled:opacity-40 text-white rounded-xl px-3 py-2 text-xs font-semibold transition-colors flex-shrink-0"
              aria-label="Send message"
            >
              {sending ? "..." : "Send"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
