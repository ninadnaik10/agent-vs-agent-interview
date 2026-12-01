import { useEffect, useRef, useState } from "react";
import { stopInterview } from "../../api";
import { calculateRubricScore } from "../../lib/score";
import type { InterviewState, Persona } from "../../types";
import ScorecardOverlay from "../scorecard/ScorecardOverlay";
import A2AInspector from "./A2AInspector";
import ChatThread, { type ChatThreadHandle } from "./ChatThread";
import RubricPanel from "./RubricPanel";
import TopBar from "./TopBar";
import "./Arena.css";

interface ArenaProps {
  interviewId: string | null;
  state: InterviewState;
  maxQuestions: number;
  persona: Persona;
  starting: boolean;
  startError: string;
  onRunAgain: () => Promise<void>;
  onNewInterview: () => void;
}

export default function Arena({
  interviewId,
  state,
  maxQuestions,
  persona,
  starting,
  startError,
  onRunAgain,
  onNewInterview,
}: ArenaProps) {
  const chatRef = useRef<ChatThreadHandle>(null);
  const [showScorecard, setShowScorecard] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState("");

  useEffect(() => {
    if (state.scorecard) setShowScorecard(true);
  }, [state.scorecard]);

  const jumpToTurn = (turn: number) => {
    setShowScorecard(false);
    window.requestAnimationFrame(() => chatRef.current?.highlightTurn(turn, "candidate"));
  };

  const endNow = async () => {
    if (!interviewId) return;
    setStopping(true);
    setStopError("");
    try {
      await stopInterview(interviewId);
    } catch (error) {
      setStopError(error instanceof Error ? error.message : "Could not stop the interview.");
    } finally {
      setStopping(false);
    }
  };

  const currentQuestion = state.messages.reduce(
    (current, message) =>
      message.agent === "hiring" && !message.closing ? Math.max(current, message.turn) : current,
    0,
  );

  const speaking =
    state.typing ??
    (state.streaming.hiring ? "hiring" : state.streaming.candidate ? "candidate" : null);

  const finished = state.phase === "done" || state.phase === "scoring";
  const errorText = state.error?.message || stopError || (!state.scorecard ? startError : "");

  return (
    <main className="arena-shell stage">
      <TopBar
        suspicion={state.suspicion}
        fitScore={calculateRubricScore(state.rubric?.requirements ?? [])}
        currentQuestion={currentQuestion}
        maxQuestions={maxQuestions}
        persona={persona}
        phase={state.phase}
        speaking={speaking}
      />

      <div className="arena-workspace">
        <RubricPanel
          rubric={state.rubric}
          onSelectTurn={(turn) => chatRef.current?.highlightTurn(turn, "candidate")}
        />

        <section className="chat-panel" aria-label="Live interview">
          <div className="chat-toolbar">
            <span className="chat-toolbar-title">
              {state.rubric
                ? `${state.rubric.role_title}${state.rubric.company ? ` · ${state.rubric.company}` : ""}`
                : "Interview"}
            </span>
            <div className="chat-actions">
              {state.scorecard && !showScorecard && (
                <button
                  type="button"
                  className="button button-small button-scorecard"
                  onClick={() => setShowScorecard(true)}
                >
                  View scorecard
                </button>
              )}
              {!state.scorecard && (
                <button
                  type="button"
                  className="button button-small button-end"
                  onClick={endNow}
                  disabled={!interviewId || stopping || finished || Boolean(state.error)}
                >
                  {stopping ? "Ending…" : "End now"}
                </button>
              )}
            </div>
          </div>

          {errorText && (
            <div className="arena-error" role="alert">
              <span aria-hidden="true">⚠</span>
              <p>
                {state.error && <strong>{state.error.agent}: </strong>}
                {errorText}
              </p>
              <button type="button" className="button button-small error-home" onClick={onNewInterview}>
                Back to home
              </button>
            </div>
          )}

          <ChatThread
            ref={chatRef}
            messages={state.messages}
            typing={state.typing}
            streaming={state.streaming}
            stretchedTurns={state.stretchReveal?.stretched_turns ?? []}
            scoring={state.phase === "scoring" && !state.scorecard}
          />
        </section>
      </div>

      <A2AInspector entries={state.a2aLog} agentCards={state.agentCards} />

      {state.scorecard && showScorecard && (
        <ScorecardOverlay
          scorecard={state.scorecard}
          stretchReveal={state.stretchReveal}
          rubric={state.rubric}
          persona={persona}
          starting={starting}
          startError={startError}
          onClose={() => setShowScorecard(false)}
          onSelectTurn={jumpToTurn}
          onRunAgain={onRunAgain}
          onNewInterview={onNewInterview}
        />
      )}
    </main>
  );
}
