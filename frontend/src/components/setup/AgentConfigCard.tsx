import { useState } from "react";
import type { AgentConfig, AgentName } from "../../types";
import "./AgentConfigCard.css";

interface AgentConfigCardProps {
  agent: AgentName;
  config: AgentConfig;
  onChange: (config: AgentConfig) => void;
  envConfigured?: boolean;
  fakeMode?: boolean;
  disabled?: boolean;
}

const copy = {
  hiring: { name: "Hiring Agent", emoji: "🧐", tagline: "Reads the job description. Asks, probes, scores." },
  candidate: { name: "Candidate Agent", emoji: "🙋", tagline: "Reads the resume. Pitches, answers, persuades." },
};

export default function AgentConfigCard({
  agent,
  config,
  onChange,
  envConfigured,
  fakeMode,
  disabled = false,
}: AgentConfigCardProps) {
  const [showKey, setShowKey] = useState(false);
  const { name, emoji, tagline } = copy[agent];
  const prefix = `${agent}-config`;

  const update = (field: keyof AgentConfig, value: string) => {
    onChange({ ...config, [field]: value });
  };

  const note = !disabled && envConfigured && !fakeMode ? "Keys loaded from .env" : "";

  return (
    <section
      className={`fighter ${agent} ${disabled ? "is-synced" : ""}`}
      aria-labelledby={`${prefix}-title`}
    >
      <header className="fighter-band">
        <span className="fighter-avatar" aria-hidden="true">{emoji}</span>
        <div className="fighter-id">
          <h3 id={`${prefix}-title`}>{name}</h3>
          <p>{tagline}</p>
        </div>
      </header>

      <div className="fighter-fields">
        {note && <p className="fighter-note">{note}</p>}

        <div className="field field-key">
          <label htmlFor={`${prefix}-key`}>API key</label>
          <div className="key-input">
            <input
              id={`${prefix}-key`}
              type={showKey ? "text" : "password"}
              value={config.api_key}
              onChange={(event) => update("api_key", event.target.value)}
              placeholder={envConfigured || fakeMode ? "Optional" : "sk-…"}
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
            />
            <button
              type="button"
              className="key-toggle"
              onClick={() => setShowKey((visible) => !visible)}
              aria-label={`${showKey ? "Hide" : "Show"} ${name} API key`}
              disabled={disabled}
            >
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor={`${prefix}-model`}>Model</label>
            <input
              id={`${prefix}-model`}
              type="text"
              value={config.model}
              onChange={(event) => update("model", event.target.value)}
              placeholder={fakeMode ? "Optional in fake mode" : "gpt-4o-mini"}
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
            />
          </div>
          <div className="field">
            <label htmlFor={`${prefix}-url`}>
              Base URL <span>optional</span>
            </label>
            <input
              id={`${prefix}-url`}
              type="url"
              value={config.base_url}
              onChange={(event) => update("base_url", event.target.value)}
              placeholder="https://api.openai.com/v1"
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
              title="Only needed for a hosted or OpenAI-compatible endpoint"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
