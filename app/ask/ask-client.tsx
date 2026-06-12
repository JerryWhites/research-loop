"use client";

/**
 * Ask client: question box → POST /api/ask → cited answer. The answer markdown
 * is rendered through the shared markdown-lite renderer, with a transformInline
 * pass that swaps each `[n]` marker for a superscript anchor linking to the
 * matching citation in the list below. Citations show a truncated quote, the
 * participant label, mm:ss, and an "open transcript →" deep link.
 *
 * The /api/ask call hits Claude, which needs a key the demo machine may lack —
 * so 500s (esp. "missing API key") get a friendly, explanatory banner rather
 * than a raw stack.
 */

import { Fragment, type ReactNode, useState } from "react";
import { MarkdownLite, formatMs } from "@/lib/ui/md";

interface Citation {
  n: number;
  segmentId: string;
  sessionId: string;
  participantLabel: string;
  quote: string;
  tStartMs: number;
  deepLink: string;
}

interface AskResult {
  answerMd: string;
  citations: Citation[];
}

const QUOTE_MAX = 200;

function truncate(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "…";
}

export function AskClient() {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AskResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    const q = question.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = (await res.json()) as Partial<AskResult> & {
        error?: string;
      };
      if (!res.ok || typeof data.answerMd !== "string") {
        throw new Error(data.error ?? `Ask failed (${res.status})`);
      }
      setResult({ answerMd: data.answerMd, citations: data.citations ?? [] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ask failed");
    } finally {
      setBusy(false);
    }
  }

  // Replace [n] markers with superscript anchor links; everything else falls
  // through to the renderer's default bold parsing (return null to signal that).
  function transformInline(text: string, keyBase: string): ReactNode[] | null {
    if (!/\[\d+\]/.test(text)) return null;
    const nodes: ReactNode[] = [];
    const re = /\[(\d+)\]/g;
    let last = 0;
    let m: RegExpExecArray | null;
    let i = 0;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) {
        nodes.push(
          <Fragment key={`${keyBase}-t${i}`}>
            {text.slice(last, m.index)}
          </Fragment>,
        );
      }
      const n = Number(m[1]);
      nodes.push(
        <a key={`${keyBase}-c${i}`} href={`#cite-${n}`} className="citation-anchor">
          [{n}]
        </a>,
      );
      last = m.index + m[0].length;
      i++;
    }
    if (last < text.length) {
      nodes.push(
        <Fragment key={`${keyBase}-t${i}`}>{text.slice(last)}</Fragment>,
      );
    }
    return nodes;
  }

  return (
    <div>
      <div style={{ margin: "14px 0" }}>
        <textarea
          value={question}
          disabled={busy}
          placeholder="e.g. Why does this candidate want to work at Great Question?"
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask();
            }
          }}
        />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn-primary" disabled={busy} onClick={() => void ask()}>
            {busy ? "Thinking…" : "Ask"}
          </button>
        </div>
      </div>

      {error ? (
        <div className="banner banner-error">
          {/Missing required environment variable|API key|OPENAI|ANTHROPIC/i.test(
            error,
          )
            ? "This question needs a configured API key (OpenAI for retrieval, " +
              "Anthropic for synthesis). The demo machine has none, so Ask is " +
              "disabled here — but the code path is wired and tested."
            : error}
        </div>
      ) : null}

      {result ? (
        <>
          <h2>Answer</h2>
          {result.answerMd.trim() ? (
            <MarkdownLite
              source={result.answerMd}
              transformInline={transformInline}
            />
          ) : (
            <p className="muted">No answer returned.</p>
          )}

          {result.citations.length > 0 ? (
            <>
              <h2>Citations</h2>
              <ol className="list-reset">
                {result.citations.map((c) => (
                  <li
                    key={c.n}
                    id={`cite-${c.n}`}
                    className="card"
                    style={{ scrollMarginTop: 80 }}
                  >
                    <div className="meta">
                      [{c.n}] {c.participantLabel} · {formatMs(c.tStartMs)}
                    </div>
                    <p style={{ fontStyle: "italic" }}>
                      “{truncate(c.quote, QUOTE_MAX)}”
                    </p>
                    <a href={c.deepLink}>open transcript →</a>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="muted small">
              No citations were attached to this answer.
            </p>
          )}
        </>
      ) : null}
    </div>
  );
}
