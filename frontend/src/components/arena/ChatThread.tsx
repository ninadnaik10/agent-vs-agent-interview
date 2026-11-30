import {
  Fragment,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type UIEvent,
} from "react";
import type { AgentName, InterviewMessage } from "../../types";
import ChatBubble from "./ChatBubble";
import TypingIndicator from "./TypingIndicator";
import "./ChatThread.css";

export interface ChatThreadHandle {
  highlightTurn: (turn: number, preferredAgent?: AgentName) => void;
}

interface ChatThreadProps {
  messages: InterviewMessage[];
  typing: AgentName | null;
  streaming: Record<AgentName, string>;
  stretchedTurns: number[];
  scoring?: boolean;
}

function previewTurn(messages: InterviewMessage[]): number {
  const latestHiringTurn = messages.reduce(
    (latest, message) => message.agent === "hiring" ? Math.max(latest, message.turn) : latest,
    0,
  );
  return Math.max(1, latestHiringTurn);
}

const ChatThread = forwardRef<ChatThreadHandle, ChatThreadProps>(function ChatThread(
  { messages, typing, streaming, stretchedTurns, scoring = false },
  ref,
) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  // Only a real user gesture may detach the view from the bottom. Smooth programmatic
  // scrolls fire scroll events mid-flight that would otherwise look like "scrolled up".
  const lastUserGesture = useRef(0);
  const highlightTimer = useRef<number | null>(null);
  const [highlightedId, setHighlightedId] = useState("");

  const motionBehavior = (): ScrollBehavior =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

  useEffect(() => {
    if (stickToBottom.current) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: motionBehavior() });
    }
  }, [messages, typing, streaming.hiring, streaming.candidate, scoring]);

  useEffect(
    () => () => {
      if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
    },
    [],
  );

  useImperativeHandle(ref, () => ({
    highlightTurn: (turn, preferredAgent) => {
      const message =
        messages.find(
          (candidate) =>
            candidate.turn === turn && (!preferredAgent || candidate.agent === preferredAgent),
        ) ?? messages.find((candidate) => candidate.turn === turn);
      if (!message) return;
      stickToBottom.current = false;
      setHighlightedId(message.id);
      document.getElementById(`message-${message.id}`)?.scrollIntoView({
        behavior: motionBehavior(),
        block: "center",
      });
      if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
      highlightTimer.current = window.setTimeout(() => setHighlightedId(""), 1800);
    },
  }));

  const markGesture = () => {
    lastUserGesture.current = Date.now();
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
    if (nearBottom) {
      stickToBottom.current = true;
    } else if (Date.now() - lastUserGesture.current < 800) {
      stickToBottom.current = false;
    }
  };

  const hasStreaming = Boolean(streaming.hiring || streaming.candidate);

  return (
    <div
      className="chat-thread"
      ref={scrollRef}
      onScroll={handleScroll}
      onWheel={markGesture}
      onTouchMove={markGesture}
      onPointerDown={markGesture}
      onKeyDown={markGesture}
      aria-live="polite"
    >
      {messages.length === 0 && !typing && !hasStreaming && (
        <div className="chat-empty">
          <span className="chat-empty-bell" aria-hidden="true">🔔</span>
          <strong>Agents are stepping into the ring</strong>
          <p>The Hiring Agent is reading the job description and building its rubric.</p>
        </div>
      )}
      {messages.map((message) => (
        <Fragment key={message.id}>
          {message.agent === "hiring" && (
            <div className={`round-divider ${message.closing ? "closing" : ""}`} aria-hidden="true">
              <span>{message.closing ? "Closing" : `Round ${message.turn}`}</span>
            </div>
          )}
          <ChatBubble
            message={message}
            highlighted={message.id === highlightedId}
            stretched={message.agent === "candidate" && stretchedTurns.includes(message.turn)}
          />
        </Fragment>
      ))}
      {(["hiring", "candidate"] as const).map((agent) =>
        streaming[agent] ? (
          <ChatBubble
            key={`preview-${agent}`}
            message={{
              id: `${agent}:preview`,
              agent,
              turn: previewTurn(messages),
              text: streaming[agent],
              closing: false,
              done: false,
            }}
            highlighted={false}
            stretched={false}
            generating
          />
        ) : null,
      )}
      {typing && <TypingIndicator agent={typing} />}
      {scoring && !typing && (
        <div className="scoring-card" role="status">
          <span aria-hidden="true">⚖️</span>
          <div>
            <strong>The Hiring Agent is writing the scorecard</strong>
            <p>Weighing every answer against the rubric.</p>
          </div>
        </div>
      )}
    </div>
  );
});

export default ChatThread;
