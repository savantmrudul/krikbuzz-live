import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export function Auth() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const { login, signup, loading, error } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await signup(email, password, name);
      }
      navigate("/");
    } catch {
      // error shown via hook
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="text-4xl mb-2">🏏</div>
          <h1 className="text-2xl font-bold text-white">KrikBuzz Live</h1>
          <p className="text-sm text-[#5a8ab4] mt-1">Live cricket, real-time predictions</p>
        </div>

        <div className="bg-[#0d1f33] rounded-2xl border border-[#1a3a5f]/40 p-6">
          {/* Tabs */}
          <div className="flex gap-1 bg-[#0a1420] rounded-xl p-1 mb-6">
            {(["login", "signup"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                  mode === m
                    ? "bg-[#1a3a6e] text-white"
                    : "text-[#5a8ab4] hover:text-white"
                }`}
              >
                {m === "login" ? "Log In" : "Sign Up"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label className="block text-xs text-[#7ba7d4] mb-1.5" htmlFor="name">Name</label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Virat Kohli Fan"
                  className="w-full bg-[#0a1420] border border-[#1a3a5f]/50 rounded-xl px-4 py-3 text-sm text-white placeholder-[#3a5a7a] outline-none focus:border-[#60b4ff]/60"
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-[#7ba7d4] mb-1.5" htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
                className="w-full bg-[#0a1420] border border-[#1a3a5f]/50 rounded-xl px-4 py-3 text-sm text-white placeholder-[#3a5a7a] outline-none focus:border-[#60b4ff]/60"
                autoComplete="email"
              />
            </div>

            <div>
              <label className="block text-xs text-[#7ba7d4] mb-1.5" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                minLength={8}
                className="w-full bg-[#0a1420] border border-[#1a3a5f]/50 rounded-xl px-4 py-3 text-sm text-white placeholder-[#3a5a7a] outline-none focus:border-[#60b4ff]/60"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
            </div>

            {error && (
              <div className="bg-red-950/30 border border-red-500/30 rounded-xl px-3 py-2">
                <p className="text-xs text-red-400">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-gradient-to-r from-[#1a3a6e] to-[#2a5a9e] text-white rounded-xl font-semibold text-sm disabled:opacity-50 hover:from-[#2a4a8e] hover:to-[#3a6abf] transition-all"
            >
              {loading ? "Please wait..." : mode === "login" ? "Log In" : "Create Account"}
            </button>
          </form>

          <p className="text-xs text-[#3a5a7a] text-center mt-4">
            Test: <span className="text-[#5a8ab4]">admin@krikbuzz.live / Admin@123456</span>
          </p>
        </div>
      </div>
    </div>
  );
}
