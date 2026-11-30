import type { InterviewMessage } from "../../types";
import "./ChatBubble.css";

interface ChatBubbleProps {
  message: InterviewMessage;
  highlighted: boolean;
  stretched: boolean;
  generating?: boolean;
}

export default function ChatBubble({
  message,
  highlighted,
  stretched,
  generating = false,
}: ChatBubbleProps) {
  const hiring = message.agent === "hiring";
  const agentName = hiring ? "Hiring Agent" : "Candidate Agent";
  const tag = message.closing ? "Closing" : `${hiring ? "Q" : "A"}${message.turn}`;

  return (
    <article
      id={`message-${message.id}`}
      className={`msg ${message.agent} ${highlighted ? "highlighted" : ""} ${stretched ? "stretched" : ""}`}
      aria-label={`${agentName}, turn ${message.turn}`}
    >
      <span className="msg-avatar" aria-hidden="true">{hiring ? "🧐" : "🙋"}</span>
      <div className="msg-body">
        <div className="msg-meta">
          <span className="msg-name">{agentName}</span>
          <span className="msg-tag">{tag}</span>
          {generating && <span className="msg-live">typing</span>}
        </div>
        <div className="msg-bubble">
          {stretched && (
            <span className="stretch-sticker" title="The candidate admitted this answer went beyond the resume">
              🤥 Stretched
            </span>
          )}
          <p>
            {message.text}
            {generating && <span className="generating-cursor" aria-hidden="true" />}
          </p>
        </div>
      </div>
    </article>
  );
}
