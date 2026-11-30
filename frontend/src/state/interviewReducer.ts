import type {
  A2AEntry,
  EvidenceEntry,
  InterviewEvent,
  InterviewMessage,
  InterviewState,
  LiveRubricRequirement,
} from "../types";

export const initialInterviewState: InterviewState = {
  phase: "setup",
  rubric: null,
  messages: [],
  typing: null,
  streaming: { hiring: "", candidate: "" },
  suspicion: { value: 0, reason: "Listening for specifics" },
  a2aLog: [],
  agentCards: null,
  scorecard: null,
  stretchReveal: null,
  error: null,
};

export type InterviewAction = { type: "reset" } | { type: "event"; event: InterviewEvent };

function messageKey(
  message: Pick<InterviewMessage, "agent" | "turn" | "closing" | "text">,
): string {
  let textHash = 0;
  for (let index = 0; index < message.text.length; index += 1) {
    textHash = (textHash * 31 + message.text.charCodeAt(index)) >>> 0;
  }
  return `${message.agent}:${message.turn}:${message.closing ? "closing" : "open"}:${message.text.length}:${textHash.toString(36)}`;
}

function addMessage(state: InterviewState, message: InterviewMessage): InterviewState {
  const streaming = state.streaming[message.agent]
    ? { ...state.streaming, [message.agent]: "" }
    : state.streaming;
  if (state.messages.some((existing) => existing.id === message.id)) {
    if (streaming === state.streaming && state.typing === null) return state;
    return { ...state, typing: null, streaming };
  }
  return { ...state, messages: [...state.messages, message], typing: null, streaming };
}

function a2aEntry(event: Extract<InterviewEvent, { type: "a2a" }>): A2AEntry {
  const serialized = JSON.stringify(event.data.payload);
  return {
    ...event.data,
    id: `${event.data.direction}:${event.data.agent}:${event.data.method}:${serialized}`,
    receivedAt: new Date().toISOString(),
  };
}

function updateRubric(
  requirement: LiveRubricRequirement,
  event: Extract<InterviewEvent, { type: "rubric_update" }>,
): LiveRubricRequirement {
  const update = event.data;
  if (requirement.id !== update.id) return requirement;
  const duplicate = requirement.history.some(
    (entry) =>
      entry.turn === update.turn &&
      entry.status === update.status &&
      entry.evidence === update.evidence,
  );
  if (duplicate) return requirement;

  const history: EvidenceEntry[] = [...requirement.history, { ...update }];
  const latest = history.reduce((current, entry) => (entry.turn >= current.turn ? entry : current));
  return {
    ...requirement,
    status: latest.status,
    evidence: latest.evidence,
    turn: latest.turn,
    history,
    revision: requirement.revision + 1,
  };
}

export function interviewReducer(
  state: InterviewState,
  action: InterviewAction,
): InterviewState {
  if (action.type === "reset") return initialInterviewState;
  const event = action.event;

  switch (event.type) {
    case "phase": {
      const done = event.data.phase === "done";
      return {
        ...state,
        phase: event.data.phase,
        typing: done ? null : state.typing,
        streaming: done ? { hiring: "", candidate: "" } : state.streaming,
      };
    }
    case "agent_cards":
      return { ...state, agentCards: event.data };
    case "rubric_init": {
      const previous = new Map(
        state.rubric?.requirements.map((requirement) => [requirement.id, requirement]) ?? [],
      );
      return {
        ...state,
        rubric: {
          role_title: event.data.role_title,
          company: event.data.company,
          requirements: event.data.requirements.map((requirement) => {
            const existing = previous.get(requirement.id);
            return (
              existing ?? {
                ...requirement,
                status: "unknown",
                evidence: "",
                history: [],
                revision: 0,
              }
            );
          }),
        },
      };
    }
    case "typing":
      return { ...state, typing: event.data.agent };
    case "llm_delta":
      return {
        ...state,
        typing: event.data.text && state.typing === event.data.agent ? null : state.typing,
        streaming: { ...state.streaming, [event.data.agent]: event.data.text },
      };
    case "hiring_message":
      return addMessage(state, {
        id: messageKey({
          agent: "hiring",
          turn: event.data.turn,
          closing: event.data.done,
          text: event.data.text,
        }),
        agent: "hiring",
        turn: event.data.turn,
        text: event.data.text,
        closing: event.data.done,
        done: event.data.done,
      });
    case "candidate_message":
      return addMessage(state, {
        id: messageKey({
          agent: "candidate",
          turn: event.data.turn,
          closing: event.data.closing,
          text: event.data.text,
        }),
        agent: "candidate",
        turn: event.data.turn,
        text: event.data.text,
        closing: event.data.closing,
        done: event.data.closing,
      });
    case "rubric_update": {
      if (!state.rubric) return state;
      let changed = false;
      const requirements = state.rubric.requirements.map((requirement) => {
        const updated = updateRubric(requirement, event);
        if (updated !== requirement) changed = true;
        return updated;
      });
      return changed ? { ...state, rubric: { ...state.rubric, requirements } } : state;
    }
    case "suspicion":
      if (
        state.suspicion.value === event.data.value &&
        state.suspicion.reason === event.data.reason
      ) {
        return state;
      }
      return { ...state, suspicion: { value: event.data.value, reason: event.data.reason } };
    case "a2a": {
      const entry = a2aEntry(event);
      if (state.a2aLog.some((existing) => existing.id === entry.id)) return state;
      return { ...state, a2aLog: [...state.a2aLog, entry] };
    }
    case "scorecard":
      return { ...state, scorecard: event.data, typing: null };
    case "stretch_reveal":
      return { ...state, stretchReveal: event.data };
    case "error":
      return {
        ...state,
        error: event.data,
        typing: null,
        streaming: { hiring: "", candidate: "" },
      };
    default:
      return state;
  }
}
