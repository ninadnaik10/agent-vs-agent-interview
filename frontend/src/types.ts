export type AgentName = "hiring" | "candidate";
export type InterviewPhase = "setup" | "interview" | "closing" | "scoring" | "done";
export type Persona = "honest" | "embellisher";
export type RubricCategory = "must" | "nice" | "values";
export type RequirementStatus = "unknown" | "weak" | "partial" | "strong" | "concern";
export type Verdict = "strong_hire" | "hire" | "lean_no" | "no_hire";

export interface AgentConfig {
  api_key: string;
  base_url: string;
  model: string;
}

export interface StartInterviewInput {
  hiring: AgentConfig;
  candidate: AgentConfig;
  resume_md: string;
  jd_md: string;
  persona: Persona;
  max_questions: number;
  pace_ms: number;
}

export interface SetupValues extends StartInterviewInput {
  sameSettings: boolean;
}

export interface Samples {
  resume: string;
  jd: string;
  fake_mode?: boolean;
  hiring_env_configured?: boolean;
  candidate_env_configured?: boolean;
}

export interface RubricRequirement {
  id: string;
  label: string;
  category: RubricCategory;
  weight: number;
}

export interface Rubric {
  role_title: string;
  company: string;
  requirements: RubricRequirement[];
}

export interface RubricUpdate {
  id: string;
  status: RequirementStatus;
  evidence: string;
  turn: number;
}

export interface EvidenceEntry extends RubricUpdate {}

export interface LiveRubricRequirement extends RubricRequirement {
  status: RequirementStatus;
  evidence: string;
  turn?: number;
  history: EvidenceEntry[];
  revision: number;
}

export interface LiveRubric {
  role_title: string;
  company: string;
  requirements: LiveRubricRequirement[];
}

export interface InterviewMessage {
  id: string;
  agent: AgentName;
  turn: number;
  text: string;
  closing: boolean;
  done: boolean;
}

export interface ScorecardRequirement {
  id: string;
  status: RequirementStatus;
  evidence: string;
  turns: number[];
}

export interface Scorecard {
  verdict: Verdict;
  headline: string;
  requirements: ScorecardRequirement[];
  strengths: string[];
  red_flags: string[];
  next_round_questions: string[];
  suspected_stretch_turns: number[];
  score: number;
}

export interface StretchReveal {
  stretched_turns: number[];
  suspected_turns: number[];
  caught: number;
  total: number;
}

export interface AgentCards {
  hiring: Record<string, unknown>;
  candidate: Record<string, unknown>;
}

export interface A2AEventData {
  direction: "request" | "response";
  agent: AgentName;
  method: string;
  payload: unknown;
}

export interface A2AEntry extends A2AEventData {
  id: string;
  receivedAt: string;
}

export interface InterviewError {
  agent: string;
  message: string;
}

export type InterviewEvent =
  | { type: "phase"; data: { phase: InterviewPhase } }
  | { type: "agent_cards"; data: AgentCards }
  | { type: "rubric_init"; data: Rubric }
  | { type: "typing"; data: { agent: AgentName } }
  | { type: "llm_delta"; data: { agent: AgentName; text: string } }
  | { type: "hiring_message"; data: { turn: number; text: string; done: boolean } }
  | { type: "candidate_message"; data: { turn: number; text: string; closing: boolean } }
  | { type: "rubric_update"; data: RubricUpdate }
  | { type: "suspicion"; data: { value: number; reason: string } }
  | { type: "scorecard"; data: Scorecard }
  | { type: "stretch_reveal"; data: StretchReveal }
  | { type: "a2a"; data: A2AEventData }
  | { type: "error"; data: InterviewError };

export interface InterviewState {
  phase: InterviewPhase;
  rubric: LiveRubric | null;
  messages: InterviewMessage[];
  typing: AgentName | null;
  streaming: Record<AgentName, string>;
  suspicion: { value: number; reason: string };
  a2aLog: A2AEntry[];
  agentCards: AgentCards | null;
  scorecard: Scorecard | null;
  stretchReveal: StretchReveal | null;
  error: InterviewError | null;
}
