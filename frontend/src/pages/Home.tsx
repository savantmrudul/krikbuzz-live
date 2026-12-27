import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, ArrowRight, BarChart3, MessageCircle, Sparkles, Target, Trophy } from "lucide-react";
import { api, getUser, clearToken } from "../lib/api";
import { Stadium } from "../components/Stadium";

interface Match {
  id: string;
  title: string;
  team1: string;
  team2: string;
  status: string;
  createdAt: string;
  _count?: { balls: number; chats: number };
}

function StatusBadge({ status }: { status: string }) {
  if (status === "LIVE") return <span className="status-pill live-pill"><i /> Live now</span>;
  if (status === "COMPLETED") return <span className="status-pill">Completed</span>;
  return <span className="status-pill">Upcoming</span>;
}

export function Home() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const user = getUser();
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    api.get<{ matches: Match[] }>("/api/matches")
      .then(res => { if (!cancelled) setMatches(res.matches); })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [attempt]);

  const featured = matches.find(m => m.status === "LIVE") ?? matches[0];
  const retry = () => { setError(false); setLoading(true); setAttempt(n => n + 1); };

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <Link to="/" className="brand-lockup" aria-label="KrikBuzz Live home">
            <span className="brand-mark"><Activity size={22} strokeWidth={2.7} /></span>
            <span>KrikBuzz<span className="brand-live"> Live</span></span>
          </Link>
          <div className="header-actions">
            <span className="header-caption"><span className="signal-dot" /> Cricket centre</span>
            {user ? <>
              <span className="user-name">{user.name}</span>
              <button className="outline-action" onClick={() => { clearToken(); navigate("/auth"); }}>Log out</button>
            </> : <Link className="outline-action" to="/auth">Log in <ArrowRight size={15} /></Link>}
          </div>
        </div>
      </header>
      <main className="home-main">
        <section className="home-hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="signal-dot" /> Live cricket experience</div>
            <h1>Cricket, in <span>real time.</span></h1>
            <p>Follow every delivery, make your predictions and talk cricket with fans as the match unfolds.</p>
            <div className="hero-actions">
              {featured && <Link to={"/match/" + featured.id} className="primary-action">Watch match <ArrowRight size={18} /></Link>}
              {!featured && <a href="#matches" className="primary-action">Explore matches <ArrowRight size={18} /></a>}
              <a href="#matches" className="hero-link">Match centre</a>
            </div>
          </div>
          <Stadium />
        </section>

        <section className="feature-strip" aria-label="App features">
          {[
            { icon: BarChart3, title: "Live scores", text: "Every ball, instantly" },
            { icon: Target, title: "Predictions", text: "Play along and score" },
            { icon: MessageCircle, title: "Fan chat", text: "Join the discussion" },
            { icon: Sparkles, title: "AI insights", text: "Explore the match" },
          ].map(({ icon: Icon, title, text }, i) => (
            <div className="feature-item" key={title} style={{ animationDelay: (i * 65) + "ms" }}>
              <span className="feature-icon"><Icon size={20} /></span>
              <span><strong>{title}</strong><small>{text}</small></span>
            </div>
          ))}
        </section>

        <section id="matches" className="matches-section">
          <div className="section-heading">
            <div><div className="section-kicker">Match centre</div><h2>Explore matches</h2></div>
            {!loading && !error && <span className="match-count">{matches.length} matches</span>}
          </div>
          {loading && <div className="match-skeleton" aria-label="Loading matches" />}
          {error && <div className="empty-card" role="alert">Could not load matches. <button className="text-action" onClick={retry}>Try again</button></div>}
          {!loading && !error && matches.length === 0 && <div className="empty-card">No matches yet. Check back soon.</div>}
          <div className="match-grid">
            {matches.map((match, i) => (
              <Link key={match.id} to={"/match/" + match.id} className="match-card" style={{ animationDelay: (i * 60) + "ms" }}>
                <div className="match-card-top"><StatusBadge status={match.status} />{match.id === "demo" && <span className="demo-pill">Demo</span>}</div>
                <div className="match-teams">
                  <span className="team-monogram">{match.team1.slice(0, 3).toUpperCase()}</span>
                  <span className="versus">VS</span>
                  <span className="team-monogram alt">{match.team2.slice(0, 3).toUpperCase()}</span>
                </div>
                <h3>{match.title}</h3>
                <p>{match.team1} vs {match.team2}</p>
                <div className="match-card-footer"><span><Trophy size={14} /> {match._count ? match._count.balls + " deliveries" : "Match centre"}</span><ArrowRight size={18} /></div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
