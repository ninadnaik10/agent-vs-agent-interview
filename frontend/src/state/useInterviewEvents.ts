import { useEffect, useReducer } from "react";
import { initialInterviewState, interviewReducer } from "./interviewReducer";
import { apiUrl } from "../config";
import type { InterviewEvent } from "../types";

const EVENT_NAMES: InterviewEvent["type"][] = [
  "phase",
  "agent_cards",
  "rubric_init",
  "typing",
  "llm_delta",
  "hiring_message",
  "candidate_message",
  "rubric_update",
  "suspicion",
  "scorecard",
  "stretch_reveal",
  "a2a",
  "error",
];

export function useInterviewEvents(interviewId: string | null) {
  const [state, dispatch] = useReducer(interviewReducer, initialInterviewState);

  useEffect(() => {
    dispatch({ type: "reset" });
    if (!interviewId) return;

    let disposed = false;
    let terminal = false;
    const source = new EventSource(apiUrl(`/api/interviews/${interviewId}/events`));

    const close = () => {
      terminal = true;
      source.close();
    };

    for (const name of EVENT_NAMES) {
      source.addEventListener(name, (rawEvent) => {
        if (disposed || terminal) return;
        try {
          const message = rawEvent as MessageEvent<string>;
          const data: unknown = JSON.parse(message.data);
          dispatch({ type: "event", event: { type: name, data } as InterviewEvent });
          if (name === "error" || (name === "phase" && isDone(data))) close();
        } catch {
          dispatch({
            type: "event",
            event: {
              type: "error",
              data: { agent: "Interview", message: "Received an unreadable server update." },
            },
          });
          close();
        }
      });
    }

    source.onerror = () => {
      if (disposed || terminal) return;
      if (source.readyState === EventSource.CLOSED) {
        dispatch({
          type: "event",
          event: {
            type: "error",
            data: {
              agent: "Connection",
              message: "The interview stream disconnected. Start the interview again to retry.",
            },
          },
        });
        close();
      }
    };

    return () => {
      disposed = true;
      source.close();
    };
  }, [interviewId]);

  return state;
}

function isDone(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "phase" in data &&
    (data as { phase?: unknown }).phase === "done"
  );
}
