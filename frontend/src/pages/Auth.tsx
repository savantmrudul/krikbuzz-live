import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export function Auth() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const { login, signup, loading, error } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (mode === "login") await login(email, password);
      else await signup(email, password, name);
      navigate("/");
    } catch { /* shown via error state */ }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-logo">
          <span className="auth-logo-icon">🏏</span>
          <h1>KrikBuzz Live</h1>
          <p>Live cricket, real-time predictions</p>
        </div>

        <div className="auth-tabs">
          {(["login", "signup"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`auth-tab${mode === m ? " active" : ""}`}>
              {m === "login" ? "Log In" : "Sign Up"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          {mode === "signup" && (
            <div className="form-field">
              <label className="form-label" htmlFor="auth-name">Name</label>
              <input id="auth-name" className="form-input" type="text" value={name}
                onChange={e => setName(e.target.value)} required placeholder="Rohit Sharma Fan" autoComplete="name" />
            </div>
          )}
          <div className="form-field">
            <label className="form-label" htmlFor="auth-email">Email</label>
            <input id="auth-email" className="form-input" type="email" value={email}
              onChange={e => setEmail(e.target.value)} required placeholder="you@example.com" autoComplete="email" />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="auth-pwd">Password</label>
            <input id="auth-pwd" className="form-input" type="password" value={password}
              onChange={e => setPassword(e.target.value)} required placeholder="••••••••" minLength={8}
              autoComplete={mode === "login" ? "current-password" : "new-password"} />
          </div>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" disabled={loading} className="form-submit">
            {loading ? "Please wait…" : mode === "login" ? "Log In" : "Create Account"}
          </button>
        </form>

        <p className="form-hint">
          Test logins: <span>fan@krikbuzz.live / Fan@123456</span>
        </p>

        <div style={{ textAlign: "center", marginTop: ".75rem" }}>
          <Link to="/" style={{ fontSize: ".75rem", color: "var(--text-mid)", textDecoration: "none" }}>← Back to matches</Link>
        </div>
      </div>
    </div>
  );
}
