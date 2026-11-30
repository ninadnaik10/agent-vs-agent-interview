import type { AgentName } from "../../types";
import "./TypingIndicator.css";

interface TypingIndicatorProps {
  agent: AgentName;
}

export default function TypingIndicator({ agent }: TypingIndicatorProps) {
  const hiring = agent === "hiring";
  return (
    <div className={`typing ${agent}`} role="status">
      <span className="msg-avatar" aria-hidden="true">{hiring ? "🧐" : "🙋"}</span>
      <div className="typing-body">
        <span className="typing-label">
          {hiring ? "Hiring Agent is weighing that answer" : "Candidate Agent is thinking"}
        </span>
        <span className="typing-bubble" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  );
}
