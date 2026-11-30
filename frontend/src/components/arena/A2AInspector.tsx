import { useState } from "react";
import type { A2AEntry, AgentCards } from "../../types";
import "./A2AInspector.css";

interface A2AInspectorProps {
  entries: A2AEntry[];
  agentCards: AgentCards | null;
}

function prettyJson(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? "null";
}

function findPartKinds(value: unknown, kinds = new Set<string>()): string[] {
  if (Array.isArray(value)) {
    value.forEach((item) => findPartKinds(item, kinds));
  } else if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    const kind = record.kind ?? record.type;
    if ((kind === "text" || kind === "data") && ("text" in record || "data" in record)) {
      kinds.add(kind);
    } else if (typeof record.text === "string") {
      kinds.add("text");
    } else if ("data" in record && "mediaType" in record) {
      kinds.add("data");
    }
    Object.values(record).forEach((item) => findPartKinds(item, kinds));
  }
  return [...kinds];
}

export default function A2AInspector({ entries, agentCards }: A2AInspectorProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState("");

  const copy = async (id: string, payload: unknown) => {
    try {
      await navigator.clipboard.writeText(prettyJson(payload));
      setCopied(id);
      window.setTimeout(() => setCopied((current) => (current === id ? "" : current)), 1400);
    } catch {
      setCopied("error");
    }
  };

  return (
    <section className={`a2a-inspector ${open ? "open" : ""}`} aria-label="A2A traffic inspector">
      <button
        type="button"
        className="a2a-toggle"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        <span className="a2a-title"><span aria-hidden="true">⇄</span> A2A traffic</span>
        <span className="a2a-count">{entries.length} messages</span>
        <span className="a2a-legend" aria-hidden="true">
          <span className="part-tag text">text part</span> crosses over
          <span className="part-tag data">data part</span> stays private
        </span>
        <span className="a2a-chevron" aria-hidden="true">{open ? "Hide ▾" : "Show ▴"}</span>
      </button>

      {open && (
        <div className="a2a-drawer">
          <div className="a2a-drawer-heading">
            <div>
              <h2>On the wire</h2>
              <p>Only text parts are forwarded to the other agent. Data parts (rubric, stretch flags) never cross.</p>
            </div>
            <span className="protocol-pill">Agent2Agent protocol</span>
          </div>

          {agentCards && (
            <div className="agent-card-list">
              {(["hiring", "candidate"] as const).map((agent) => (
                <details className={`agent-card-detail ${agent}`} key={agent}>
                  <summary>
                    <span aria-hidden="true">{agent === "hiring" ? "🧐" : "🙋"}</span>
                    <strong>{agent === "hiring" ? "Hiring" : "Candidate"} Agent Card</strong>
                    <span>Discovered</span>
                  </summary>
                  <pre>{prettyJson(agentCards[agent])}</pre>
                </details>
              ))}
            </div>
          )}

          <div className="a2a-log">
            {entries.length === 0 && (
              <p className="a2a-empty">Protocol requests will appear when the agents connect.</p>
            )}
            {entries.map((entry, index) => {
              const partKinds = findPartKinds(entry.payload);
              return (
                <details className={`a2a-entry ${entry.direction}`} key={entry.id}>
                  <summary>
                    <span className="traffic-number">{index + 1}</span>
                    <span className={`traffic-direction ${entry.direction}`} aria-label={entry.direction}>
                      {entry.direction === "request" ? "↗" : "↙"}
                    </span>
                    <span className={`traffic-agent ${entry.agent}`}>
                      {entry.agent === "hiring" ? "Hiring" : "Candidate"}
                    </span>
                    <strong className="traffic-method">{entry.method}</strong>
                    <span className="traffic-parts">
                      {partKinds.map((kind) => (
                        <span key={kind} className={`part-tag ${kind}`}>{kind} part</span>
                      ))}
                    </span>
                    <time dateTime={entry.receivedAt}>
                      {new Date(entry.receivedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </time>
                  </summary>
                  <div className="traffic-json-wrap">
                    <button
                      type="button"
                      className="copy-json"
                      onClick={() => copy(entry.id, entry.payload)}
                    >
                      {copied === entry.id ? "Copied!" : "Copy JSON"}
                    </button>
                    <pre>{prettyJson(entry.payload)}</pre>
                  </div>
                </details>
              );
            })}
            {copied === "error" && <p className="copy-error" role="alert">Could not access the clipboard.</p>}
          </div>
        </div>
      )}
    </section>
  );
}
