import { ArrowRight, MessageCircle, Sparkles, Target } from "lucide-react";
import { CricketGraphic } from "./CricketGraphic";

type Action = "predict" | "chat" | "ask";

interface OverviewProps {
  title: string;
  status: string;
  score?: { runs: number; wickets: number; legalBalls: number; runRate: number };
  lastBall?: { commentary: string; over: number; ball: number } | null;
  onSelect: (tab: Action) => void;
}

export function MatchOverview({ title, status, score, lastBall, onSelect }: OverviewProps) {
  return (
    <section className="match-overview">
      <div className="overview-scene">
        <img src="/cricket-broadcast.svg" alt="" />
        <div className="overview-scene-copy">
          <span className="overview-kicker"><i /> Match centre</span>
          <h2>{title}</h2>
          <p>{status === "LIVE" ? "Live match coverage" : status === "COMPLETED" ? "Match completed" : "Match preview"}</p>
        </div>
      </div>
      {score && (
        <div className="overview-stats">
          <div><span>Current score</span><strong>{score.runs}/{score.wickets}</strong></div>
          <div><span>Overs</span><strong>{Math.floor(score.legalBalls / 6)}.{score.legalBalls % 6}</strong></div>
          <div><span>Run rate</span><strong>{score.runRate}</strong></div>
        </div>
      )}
      {lastBall && (
        <div className="overview-delivery">
          <div className="overview-delivery-head"><span className="signal-dot" /> Latest delivery <b>{lastBall.over + 1}.{lastBall.ball}</b></div>
          <p>{lastBall.commentary}</p>
        </div>
      )}
      <div className="overview-actions">
        <div className="section-kicker">Fan zone</div>
        <h3>Get involved</h3>
        <div className="overview-action-grid">
          {([
            { id: "predict", label: "Predictions", text: "Predict the next over", icon: Target, art: "bat" },
            { id: "chat", label: "Fan chat", text: "Talk with the crowd", icon: MessageCircle, art: "ball" },
            { id: "ask", label: "Ask AI", text: "Explore match insights", icon: Sparkles, art: "radar" },
          ] as const).map(({ id, label, text, icon: Icon, art }) => (
            <button key={id} className="overview-action" onClick={() => onSelect(id)}>
              <span className="overview-action-art"><CricketGraphic kind={art} /></span>
              <span className="overview-action-copy"><span className="overview-action-title"><Icon size={15} /> {label}</span><small>{text}</small></span>
              <ArrowRight size={15} className="overview-arrow" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
