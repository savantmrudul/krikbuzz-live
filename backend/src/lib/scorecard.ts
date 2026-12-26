export interface BallData {
  seq: number;
  innings: number;
  over: number;
  ball: number;
  batsmanName: string;
  bowlerName: string;
  runs: number;
  extras: number;
  extraType?: string | null;
  wicket: boolean;
  wicketType?: string | null;
  wicketPlayer?: string | null;
  commentary: string;
  createdAt: Date;
}

export interface BatsmanStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal?: string;
}

export interface BowlerStats {
  name: string;
  overs: number;
  balls: number;
  runs: number;
  wickets: number;
  economy: number;
}

export interface InningsScore {
  innings: number;
  runs: number;
  wickets: number;
  overs: number;
  legalBalls: number;
  runRate: number;
  extras: number;
  batsmen: Record<string, BatsmanStats>;
  bowlers: Record<string, BowlerStats>;
  currentBatsmen: string[];
  currentBowler: string;
  lastBall?: BallData;
  overSummaries: Record<number, number[]>;
}

export function computeScorecard(balls: BallData[]): Record<string, InningsScore> {
  const innings: Record<string, InningsScore> = {};

  for (const b of balls) {
    if (!innings[b.innings]) {
      innings[b.innings] = {
        innings: b.innings,
        runs: 0,
        wickets: 0,
        overs: 0,
        legalBalls: 0,
        runRate: 0,
        extras: 0,
        batsmen: {},
        bowlers: {},
        currentBatsmen: [],
        currentBowler: "",
        overSummaries: {},
      };
    }

    const inn = innings[b.innings];
    const isLegal = !b.extraType || (b.extraType !== "wide" && b.extraType !== "no-ball");

    // Totals
    inn.runs += b.runs + b.extras;
    inn.extras += b.extras;
    if (isLegal) {
      inn.legalBalls++;
      inn.overs = Math.floor(inn.legalBalls / 6) + (inn.legalBalls % 6) / 10;
    }
    if (b.wicket) inn.wickets++;

    // Run rate
    const totalOvers = Math.floor(inn.legalBalls / 6) + (inn.legalBalls % 6) / 6;
    inn.runRate = totalOvers > 0 ? parseFloat((inn.runs / totalOvers).toFixed(2)) : 0;

    // Batsman stats
    if (!inn.batsmen[b.batsmanName]) {
      inn.batsmen[b.batsmanName] = {
        name: b.batsmanName,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
      };
    }
    const bat = inn.batsmen[b.batsmanName];
    bat.runs += b.runs;
    if (isLegal) bat.balls++;
    if (b.runs === 4) bat.fours++;
    if (b.runs === 6) bat.sixes++;
    bat.strikeRate = bat.balls > 0 ? parseFloat(((bat.runs / bat.balls) * 100).toFixed(2)) : 0;
    if (b.wicket && b.wicketPlayer === b.batsmanName) {
      bat.isOut = true;
      bat.dismissal = b.wicketType || "out";
    }

    // Bowler stats
    if (!inn.bowlers[b.bowlerName]) {
      inn.bowlers[b.bowlerName] = {
        name: b.bowlerName,
        overs: 0,
        balls: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
      };
    }
    const bowl = inn.bowlers[b.bowlerName];
    bowl.runs += b.runs + b.extras;
    if (isLegal) {
      bowl.balls++;
      bowl.overs = Math.floor(bowl.balls / 6) + (bowl.balls % 6) / 10;
    }
    if (b.wicket) bowl.wickets++;
    const bowlOvers = Math.floor(bowl.balls / 6) + (bowl.balls % 6) / 6;
    bowl.economy = bowlOvers > 0 ? parseFloat((bowl.runs / bowlOvers).toFixed(2)) : 0;

    // Over summary
    if (!inn.overSummaries[b.over]) inn.overSummaries[b.over] = [];
    inn.overSummaries[b.over].push(b.runs + b.extras);

    // Tracking
    inn.currentBowler = b.bowlerName;
    inn.lastBall = b;
    if (!inn.currentBatsmen.includes(b.batsmanName)) {
      inn.currentBatsmen = [b.batsmanName, ...inn.currentBatsmen.filter((x) => x !== b.batsmanName)].slice(0, 2);
    }
    if (b.wicket && b.wicketPlayer) {
      inn.currentBatsmen = inn.currentBatsmen.filter((x) => x !== b.wicketPlayer);
    }
  }

  return innings;
}

export function getOverRuns(balls: BallData[], innings: number, over: number): number {
  return balls
    .filter((b) => b.innings === innings && b.over === over)
    .reduce((sum, b) => sum + b.runs + b.extras, 0);
}

export function getRunBucket(runs: number): string {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}
