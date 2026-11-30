import { useRef, useState, type DragEvent, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import "./DocumentStep.css";

interface DocumentStepProps {
  kind: "resume" | "jd";
  value: string;
  sample?: string;
  onChange: (value: string) => void;
  children?: ReactNode;
}

const copy = {
  resume: {
    side: "candidate",
    emoji: "🙋",
    title: "The resume",
    who: "Only the Candidate Agent reads this. It’s their single source of truth.",
    sample: "Use sample resume",
    placeholder: "# Your name\n\n## Experience\n### Company — Role, 2022–present\n- What you built and the result",
    upload: "resume",
  },
  jd: {
    side: "hiring",
    emoji: "🧐",
    title: "The job description",
    who: "Only the Hiring Agent reads this. It builds the rubric from it.",
    sample: "Use sample JD",
    placeholder: "# Role title — Company\n\n## Must have\n- …\n\n## Nice to have\n- …",
    upload: "job description",
  },
} as const;

export default function DocumentStep({ kind, value, sample, onChange, children }: DocumentStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState("");
  const [fileName, setFileName] = useState("");
  const text = copy[kind];

  const readFile = (file?: File) => {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!name.endsWith(".md") && !name.endsWith(".txt")) {
      setFileError("Choose a .md or .txt file.");
      return;
    }
    setFileError("");
    const reader = new FileReader();
    reader.onload = () => {
      onChange(typeof reader.result === "string" ? reader.result : "");
      setFileName(file.name);
    };
    reader.onerror = () => setFileError("Could not read that file. Paste the text instead.");
    reader.readAsText(file);
  };

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    readFile(event.dataTransfer.files[0]);
  };

  return (
    <div className={`setup-step doc-step side-${text.side}`} aria-labelledby={`${kind}-heading`}>
      <header className="doc-heading">
        <span className="doc-badge" aria-hidden="true">{text.emoji}</span>
        <div>
          <h2 id={`${kind}-heading`}>{text.title}</h2>
          <p>{text.who}</p>
        </div>
        <button
          type="button"
          className="button button-small doc-sample"
          onClick={() => {
            if (!sample) return;
            onChange(sample);
            setFileName("");
          }}
          disabled={!sample}
        >
          {text.sample}
        </button>
      </header>

      <div className="doc-grid">
        <div
          className={`doc-editor ${dragging ? "dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          <div className="doc-editor-bar">
            <label htmlFor={`${kind}-paste`}>Markdown</label>
            <span className="doc-editor-meta">
              {fileName ? `${fileName} · ` : ""}
              {value.length.toLocaleString()} chars
            </span>
            <button type="button" className="doc-upload" onClick={() => inputRef.current?.click()}>
              Upload .md
            </button>
            <input
              ref={inputRef}
              className="visually-hidden"
              type="file"
              accept=".md,.txt,text/markdown,text/plain"
              onChange={(event) => {
                readFile(event.target.files?.[0]);
                event.target.value = "";
              }}
              aria-label={`Upload ${text.upload}`}
            />
          </div>
          <textarea
            id={`${kind}-paste`}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={text.placeholder}
            spellCheck={false}
          />
          {!value && <span className="doc-drop-hint" aria-hidden="true">or drop a file anywhere here</span>}
          {dragging && (
            <div className="doc-drop-overlay" aria-hidden="true">
              <span>Drop it</span>
            </div>
          )}
        </div>

        <div className="doc-sheet" aria-label="Rendered preview">
          <div className="doc-sheet-scroll">
            {value.trim() ? (
              <ReactMarkdown>{value}</ReactMarkdown>
            ) : (
              <div className="doc-sheet-empty">
                <span aria-hidden="true">{text.emoji}</span>
                <p>The rendered preview shows up here.</p>
              </div>
            )}
          </div>
        </div>
      </div>
      {fileError && <p className="form-error" role="alert">{fileError}</p>}
      {children}
    </div>
  );
}
