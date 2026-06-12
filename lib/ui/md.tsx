/**
 * Markdown-lite renderer. The analysis/ask prompts emit small, predictable
 * markdown (paragraphs, "## " headers, "- " lists, "**bold**"), so a full
 * markdown library would be dead weight (and COMMON.md forbids new deps).
 * This renders exactly that subset and nothing more — anything fancier degrades
 * to plain text rather than rendering raw markup.
 *
 * Design: a pure, dependency-free pass. `renderInline` handles **bold** within
 * a line; the block pass splits on blank lines and recognizes headers and
 * unordered lists. `transformInline` lets the Ask page swap [n] citation
 * markers for superscript anchors before bold-parsing runs.
 */

import { Fragment, type ReactNode } from "react";

/** Split a line into React nodes, turning **bold** spans into <strong>. */
function renderInline(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      nodes.push(
        <Fragment key={`${keyBase}-t${i}`}>{text.slice(last, m.index)}</Fragment>,
      );
    }
    nodes.push(<strong key={`${keyBase}-b${i}`}>{m[1]}</strong>);
    last = m.index + m[0].length;
    i++;
  }
  if (last < text.length) {
    nodes.push(<Fragment key={`${keyBase}-t${i}`}>{text.slice(last)}</Fragment>);
  }
  return nodes;
}

export interface MarkdownLiteProps {
  source: string;
  /**
   * Optional per-line transform applied to raw text BEFORE inline bold parsing
   * — used by the Ask page to convert [n] markers into anchor nodes. Receives
   * the raw line text and a stable key base; returns React nodes. When it
   * returns null the default `renderInline` runs.
   */
  transformInline?: (text: string, keyBase: string) => ReactNode[] | null;
}

/**
 * Render the supported markdown subset. Blocks are separated by blank lines;
 * a block of "- " lines becomes a <ul>, a "## " line becomes an <h3>, anything
 * else is a paragraph (with single newlines preserved as <br/>).
 */
export function MarkdownLite({ source, transformInline }: MarkdownLiteProps): ReactNode {
  const inline = (text: string, keyBase: string): ReactNode[] =>
    transformInline?.(text, keyBase) ?? renderInline(text, keyBase);

  const blocks = source.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return (
    <div className="md">
      {blocks.map((block, bi) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        const lines = trimmed.split("\n");

        // Unordered list: every non-empty line starts with "- ".
        if (lines.every((l) => /^\s*-\s+/.test(l))) {
          return (
            <ul key={`b${bi}`}>
              {lines.map((l, li) => (
                <li key={`b${bi}-l${li}`}>
                  {inline(l.replace(/^\s*-\s+/, ""), `b${bi}-l${li}`)}
                </li>
              ))}
            </ul>
          );
        }

        // Header: a single "## " (or "# ") line.
        const header = trimmed.match(/^(#{1,3})\s+(.*)$/);
        if (header && lines.length === 1) {
          return <h3 key={`b${bi}`}>{inline(header[2], `b${bi}`)}</h3>;
        }

        // Paragraph; preserve internal single newlines as line breaks.
        return (
          <p key={`b${bi}`}>
            {lines.map((l, li) => (
              <Fragment key={`b${bi}-l${li}`}>
                {li > 0 ? <br /> : null}
                {inline(l, `b${bi}-l${li}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

/** Format milliseconds as mm:ss (used by chapters, highlights, citations). */
export function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${mm}:${String(ss).padStart(2, "0")}`;
}
