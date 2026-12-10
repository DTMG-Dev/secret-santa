export interface EventOptions {
  noMutual: boolean;
  avoidSameTeam: boolean;
}

export interface EventInfo {
  id: string;
  name: string;
  budget: string;
  exchangeDate: string | null;
  message: string;
  options: EventOptions;
  drawn: boolean;
  drawLocked: boolean;
  drawStale: boolean;
  lastDrawAt: string | null;
  drawLog: string[];
  participantCount?: number;
  viewedCount?: number;
}

export interface Participant {
  id: string;
  name: string;
  email: string;
  team: string;
  link: string;
  tokenIssuedAt: string;
  firstViewedAt: string | null;
  lastViewedAt: string | null;
  viewCount: number;
}

export interface ParticipantInput {
  name: string;
  email: string;
  team: string;
}

export type RuleType = 'exclusion' | 'fixed';

export interface Rule {
  id: string;
  type: RuleType;
  giver: string;
  receiver: string;
  twoWay: boolean;
}

export interface PersonRef {
  id: string;
  name: string;
  team: string;
}

export interface ResultRow {
  giver: PersonRef;
  receiver: PersonRef;
}

export interface PublicEvent {
  name: string;
  budget: string;
  exchangeDate: string | null;
  message: string;
}

export interface ParticipantView {
  status: 'invalid' | 'pending' | 'ready';
  firstName: string | null;
  receiverName: string | null;
  event: PublicEvent | null;
}

export interface ApiErrorBody {
  error: string;
  details?: { conflicts?: string[]; errors?: string[] } | { path: string; message: string }[];
}
