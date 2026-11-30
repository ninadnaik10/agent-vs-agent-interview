import "./VsSplash.css";

export default function VsSplash() {
  return (
    <div className="vs-splash" role="status" aria-label="Hiring Agent versus Candidate Agent">
      <div className="vs-half vs-left">
        <div className="vs-fighter">
          <span className="vs-portrait" aria-hidden="true">🧐</span>
          <strong className="vs-name">Hiring Agent</strong>
          <span className="vs-role">Holds the job description</span>
        </div>
      </div>
      <div className="vs-half vs-right">
        <div className="vs-fighter">
          <span className="vs-portrait" aria-hidden="true">🙋</span>
          <strong className="vs-name">Candidate Agent</strong>
          <span className="vs-role">Holds the resume</span>
        </div>
      </div>
      <div className="vs-slash-ink" aria-hidden="true" />
      <div className="vs-slash" aria-hidden="true" />
      <div className="vs-mark" aria-hidden="true">VS</div>
      <div className="vs-fight" aria-hidden="true">Interview!</div>
    </div>
  );
}
