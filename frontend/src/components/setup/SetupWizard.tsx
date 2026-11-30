import { useEffect, useState } from "react";
import { getSamples } from "../../api";
import type { AgentConfig, Samples, SetupValues } from "../../types";
import AgentConfigCard from "./AgentConfigCard";
import DocumentStep from "./DocumentStep";
import InterviewOptions from "./InterviewOptions";
import "./SetupWizard.css";

interface SetupWizardProps {
  values: SetupValues;
  onChange: (values: SetupValues) => void;
  onStart: (values: SetupValues) => Promise<void>;
  starting: boolean;
  serverError: string;
}

const steps = ["Agents", "Resume", "Job description"];

export default function SetupWizard({
  values,
  onChange,
  onStart,
  starting,
  serverError,
}: SetupWizardProps) {
  const [step, setStep] = useState(0);
  const [samples, setSamples] = useState<Samples | null>(null);
  const [sampleError, setSampleError] = useState("");
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    let active = true;
    getSamples()
      .then((result) => {
        if (active) setSamples(result);
      })
      .catch(() => {
        if (active) setSampleError("Samples are unavailable. You can still paste or drop a file.");
      });
    return () => {
      active = false;
    };
  }, []);

  const updateAgent = (agent: "hiring" | "candidate", config: AgentConfig) => {
    if (agent === "hiring" && values.sameSettings) {
      onChange({ ...values, hiring: config, candidate: config });
    } else {
      onChange({ ...values, [agent]: config });
    }
    setValidationError("");
  };

  const validateAgent = (config: AgentConfig, label: string, envConfigured?: boolean) => {
    if (samples?.fake_mode || envConfigured) return "";
    if (!config.api_key.trim()) return `${label} needs an API key, or configure an .env fallback.`;
    if (!config.model.trim()) return `${label} needs a model name, or configure an .env fallback.`;
    return "";
  };

  const validateAgents = () => {
    const hiringError = validateAgent(values.hiring, "Hiring Agent", samples?.hiring_env_configured);
    if (hiringError) return hiringError;
    return validateAgent(values.candidate, "Candidate Agent", samples?.candidate_env_configured);
  };

  const goTo = (target: number) => {
    if (target > step) {
      const error = validateAgents();
      if (error) {
        setStep(0);
        setValidationError(error);
        return;
      }
      if (target > 1 && !values.resume_md.trim()) {
        setStep(1);
        setValidationError("Add a resume to continue.");
        return;
      }
    }
    setValidationError("");
    setStep(target);
  };

  const submit = async () => {
    if (!values.jd_md.trim()) {
      setValidationError("Add a job description to continue.");
      return;
    }
    const agentError = validateAgents();
    if (agentError) {
      setStep(0);
      setValidationError(agentError);
      return;
    }
    if (!values.resume_md.trim()) {
      setStep(1);
      setValidationError("Add a resume to continue.");
      return;
    }
    setValidationError("");
    await onStart(values);
  };

  const toggleSame = (sameSettings: boolean) => {
    onChange({
      ...values,
      sameSettings,
      candidate: sameSettings ? values.hiring : values.candidate,
    });
    setValidationError("");
  };

  return (
    <main className="setup-screen stage">
      <header className={`setup-hero ${step > 0 ? "compact" : ""}`}>
        <h1 className="poster-title" aria-label="Agent vs Agent: The Interview">
          <span className="poster-plate plate-hiring" aria-hidden="true">Agent</span>
          <span className="poster-vs" aria-hidden="true">vs</span>
          <span className="poster-plate plate-candidate" aria-hidden="true">Agent</span>
        </h1>
        <p className="poster-sub" hidden={step > 0}>
          <strong>The Interview.</strong> Drop in a resume and a job description. Two AI agents
          talk it out over A2A while you watch.
        </p>
        {samples?.fake_mode && <span className="fake-badge">Fake mode · no API calls</span>}
      </header>

      <nav className="round-track" aria-label="Setup progress">
        <ol>
          {steps.map((label, index) => {
            const state = index === step ? "active" : index < step ? "complete" : "upcoming";
            return (
              <li key={label} className={state}>
                <button
                  type="button"
                  onClick={() => goTo(index)}
                  aria-current={index === step ? "step" : undefined}
                  disabled={starting}
                >
                  <span className="round-num" aria-hidden="true">
                    {index < step ? "✓" : index + 1}
                  </span>
                  <span>{label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className={`setup-panel step-${step}`}>
        {step === 0 && (
          <div className="setup-step" aria-labelledby="agents-heading">
            <h2 id="agents-heading" className="visually-hidden">Configure the agents</h2>
            <div className="fight-card">
              <AgentConfigCard
                agent="hiring"
                config={values.hiring}
                onChange={(config) => updateAgent("hiring", config)}
                envConfigured={samples?.hiring_env_configured}
                fakeMode={samples?.fake_mode}
              />

              <div className="fight-card-center">
                <span className="vs-medallion" aria-hidden="true">VS</span>
                <label className="link-toggle">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={values.sameSettings}
                    onChange={(event) => toggleSame(event.target.checked)}
                  />
                  <span className="switch-track" aria-hidden="true"><span /></span>
                  <span className="link-toggle-text">Same settings for both</span>
                </label>
              </div>

              <AgentConfigCard
                agent="candidate"
                config={values.candidate}
                onChange={(config) => updateAgent("candidate", config)}
                envConfigured={samples?.candidate_env_configured}
                fakeMode={samples?.fake_mode}
                disabled={values.sameSettings}
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <DocumentStep
            kind="resume"
            value={values.resume_md}
            sample={samples?.resume}
            onChange={(resume_md) => {
              onChange({ ...values, resume_md });
              setValidationError("");
            }}
          />
        )}

        {step === 2 && (
          <DocumentStep
            kind="jd"
            value={values.jd_md}
            sample={samples?.jd}
            onChange={(jd_md) => {
              onChange({ ...values, jd_md });
              setValidationError("");
            }}
          >
            <InterviewOptions values={values} onChange={onChange} starting={starting} />
          </DocumentStep>
        )}

        {sampleError && <p className="inline-note">{sampleError}</p>}
        {(validationError || serverError) && (
          <p className="form-error" role="alert">
            {validationError || serverError}
          </p>
        )}

        <footer className="setup-actions">
          {step > 0 ? (
            <button
              type="button"
              className="button button-ghost"
              onClick={() => goTo(step - 1)}
              disabled={starting}
            >
              ← Back
            </button>
          ) : (
            <span className="setup-hint">Each side can run a different OpenAI-compatible model.</span>
          )}
          {step < 2 ? (
            <button type="button" className="button button-primary" onClick={() => goTo(step + 1)}>
              Next: {step === 0 ? "resume" : "job description"}
            </button>
          ) : (
            <button type="button" className="button button-go" onClick={submit} disabled={starting}>
              {starting ? "Starting…" : "Start interview"}
            </button>
          )}
        </footer>
      </section>

      <p className="privacy-note">
        Setup, including API keys, is saved in this browser. Keys use server memory only during the interview.
      </p>
    </main>
  );
}
