import { useCallback, useEffect, useState } from "react";
import { startInterview } from "./api";
import Arena from "./components/arena/Arena";
import VsSplash from "./components/arena/VsSplash";
import SetupWizard from "./components/setup/SetupWizard";
import { useInterviewEvents } from "./state/useInterviewEvents";
import { loadInterviewId, loadSetup, saveInterviewId, saveSetup } from "./state/persistence";
import type { SetupValues, StartInterviewInput } from "./types";

const initialSetup: SetupValues = {
  hiring: { api_key: "", base_url: "", model: "" },
  candidate: { api_key: "", base_url: "", model: "" },
  resume_md: "",
  jd_md: "",
  persona: "honest",
  max_questions: 8,
  pace_ms: 1500,
  sameSettings: true,
};

function toStartInput(values: SetupValues): StartInterviewInput {
  return {
    hiring: values.hiring,
    candidate: values.candidate,
    resume_md: values.resume_md,
    jd_md: values.jd_md,
    persona: values.persona,
    max_questions: values.max_questions,
    pace_ms: values.pace_ms,
  };
}

export default function App() {
  const [setup, setSetup] = useState<SetupValues>(() => loadSetup(initialSetup));
  const [interviewId, setInterviewId] = useState<string | null>(() => loadInterviewId());
  const [screen, setScreen] = useState<"setup" | "arena">(interviewId ? "arena" : "setup");
  const [showSplash, setShowSplash] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const interview = useInterviewEvents(interviewId);

  useEffect(() => saveSetup(setup), [setup]);
  useEffect(() => saveInterviewId(interviewId), [interviewId]);

  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), 1600);
    return () => window.clearTimeout(timer);
  }, [showSplash, interviewId]);

  const handleStart = useCallback(async (values: SetupValues) => {
    setStarting(true);
    setStartError("");
    try {
      const result = await startInterview(toStartInput(values));
      setSetup(values);
      setInterviewId(result.interview_id);
      setScreen("arena");
      setShowSplash(true);
    } catch (error) {
      setStartError(error instanceof Error ? error.message : "Could not start the interview.");
    } finally {
      setStarting(false);
    }
  }, []);

  const handleNewInterview = useCallback(() => {
    setInterviewId(null);
    setScreen("setup");
    setShowSplash(false);
    setStartError("");
  }, []);

  return (
    <>
      {screen === "setup" ? (
        <SetupWizard
          values={setup}
          onChange={setSetup}
          onStart={handleStart}
          starting={starting}
          serverError={startError}
        />
      ) : (
        <Arena
          interviewId={interviewId}
          state={interview}
          maxQuestions={setup.max_questions}
          persona={setup.persona}
          starting={starting}
          startError={startError}
          onRunAgain={() => handleStart(setup)}
          onNewInterview={handleNewInterview}
        />
      )}
      {showSplash && <VsSplash />}
    </>
  );
}
