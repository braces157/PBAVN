export interface UmbTournament {
  gameNo: number;
  cscNo: number;
  status: "PLAYING" | "FINISHED" | string;
  eventCode: string;
  titleEn: string;
  titleKo: string;
  cityEn: string;
  cityKo: string;
  countryCode: string;
  venueTimeZone: string | null;
  startDate: string;
  endDate: string;
  logoUrl: string | null;
}

export interface UmbMatchPlayer {
  playerNo: number;
  nameEn: string;
  nameKo: string;
  nick: string;
  nationality: string;
  photoUrl: string | null;
  flagUrl: string | null;
  score: number;
  innings: number;
  average: number | null;
  highRun1: number;
  highRun2: number;
  extScore: number;
  result: "WIN" | "LOSE" | "DRAW" | "NONE";
  brokeFirst: boolean;
  isTbd?: boolean;
}

export interface UmbMatch {
  matchNo: number;
  gameNo: number;
  stageType: string;
  stageName: string;
  groupName: string;
  tableNo: number;
  datetime: string;
  kickoffIso: string | null;
  status: string;
  hasRecord: boolean;
  replayNo: number;
  highlightNo: number;
  liveId: string;
  broadNo: number;
  titleEn?: string;
  titleKo?: string;
  players: UmbMatchPlayer[];
}

export interface UmbInningTurn {
  inning: number;
  players: Array<{ addScore: number; sumScore: number }>;
}

export interface UmbMatchRecord {
  matchNo: number;
  gameTitle: string;
  players: UmbMatchPlayer[];
  sets: Array<{ setNo: number; innings: UmbInningTurn[] }>;
}

export interface UmbLiveTable {
  tableNo: number;
  roundLabel: string;
  kickoff: string;
  kickoffIso: string | null;
  innings: number;
  status: "playing" | "paused" | "scheduled" | "unknown";
  currentPlayerId: string | null;
  lastEventAtMs?: number | null;
  matchNo?: number | null;
  players: Array<{
    id: string | null;
    playerNo?: number | null;
    name: string;
    photoUrl?: string | null;
    score: number;
    currentRun: number;
    average: number | null;
    highRun: number;
    timeoutsUsed: number;
    isCurrent: boolean;
  }>;
}

export interface UmbLiveFeed {
  reachable: boolean;
  fetchedAt: string;
  activeTournament: UmbTournament | null;
  tables: UmbLiveTable[];
  todayMatches: UmbMatch[];
  scheduleMatches: UmbMatch[];
  streams: Array<{
    broadNo: number;
    title: string;
    viewers: number;
    liveId: string;
    official: boolean;
  }>;
}

export type UmbLivePollResponse = Omit<UmbLiveFeed, "todayMatches" | "scheduleMatches">;

export interface UmbScheduleData {
  reachable: boolean;
  activeTournament: UmbTournament | null;
  selectedTournament: UmbTournament | null;
  tournaments: UmbTournament[];
  matches: UmbMatch[];
  liveTables: UmbLiveTable[];
}

export interface UmbRankingRow {
  pos: number;
  name: string;
  federation: string;
  points: number;
  playerNo?: number | null;
  photoUrl?: string | null;
}

export interface UmbRankingsData {
  reachable: boolean;
  editionLabel: string;
  pdfUrl: string | null;
  rows: UmbRankingRow[];
}

export interface UmbPlayerIndexEntry {
  playerNo: number;
  nameEn: string;
  nameKo: string;
  nick: string;
  nationality: string;
  photoUrl: string | null;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  totalScore: number;
  totalInnings: number;
  average: number | null;
  bestHighRun: number;
  eventsCount: number;
  lastMatchDate: string;
  recentGameNos: number[];
}

export interface UmbPlayerHero extends UmbPlayerIndexEntry {
  pbaMemCode: string | null;
}

export interface UmbPlayerDetails {
  reachable: boolean;
  playerNo: number;
  photoUrl: string | null;
  worldRank: number | null;
  worldPoints: number | null;
  recentMatches: Array<UmbMatch & { tournamentTitle: string }>;
  upcomingMatches: Array<UmbMatch & { tournamentTitle: string }>;
  tournamentsPlayed: UmbTournament[];
}

export interface UmbPlayerSummary extends UmbPlayerIndexEntry {
  worldRank: number | null;
  worldPoints: number | null;
  pbaMemCode: string | null;
}

export interface UmbPlayerProfile {
  reachable: boolean;
  player: UmbPlayerSummary;
  recentMatches: Array<UmbMatch & { tournamentTitle: string }>;
  upcomingMatches: Array<UmbMatch & { tournamentTitle: string }>;
  tournamentsPlayed: UmbTournament[];
}

export interface UmbPlayerBridge {
  pbaNameKo: string | null;
  pbaMemCode: string | null;
  umbRanking: UmbRankingRow | null;
  umbPlayerNo: number | null;
  recentMatches: UmbMatch[];
}
