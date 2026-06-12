/**
 * Session detail (server component). Loads the session, guide, segments,
 * chapters, highlights, and tags, then renders: header (label/title/status/
 * date/tags), the markdown summary, chapters (mm:ss ranges, deep-linked),
 * highlights (label + why + quote, deep-linked), and the full transcript via
 * the Transcript client wrapper (the #t= scroll-highlight target).
 */

import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getSession,
  getGuide,
  getSegments,
  getChapters,
  getHighlights,
  getTags,
} from "@/lib/db/queries";
import { findGuide } from "@/lib/moderator/guide";
import { MarkdownLite, formatMs } from "@/lib/ui/md";
import { Transcript, type TranscriptSegment } from "./transcript";

export const dynamic = "force-dynamic";

function formatDate(s: string): string {
  const iso = /[zZ]$/.test(s) ? s : s.replace(" ", "T") + "Z";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return s;
  return d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const session = await getSession(id);
  if (!session) notFound();

  const guide =
    (await getGuide(session.guideId)) ?? findGuide(session.guideId) ?? null;

  const [segments, chapters, highlights, tags] = await Promise.all([
    getSegments(id),
    getChapters(id),
    getHighlights(id),
    getTags(id),
  ]);

  const segmentById = new Map(segments.map((s) => [s.id, s]));

  const transcriptSegments: TranscriptSegment[] = segments.map((s) => ({
    id: s.id,
    speaker: s.speaker,
    text: s.text,
    tStartMs: s.tStartMs,
  }));

  return (
    <>
      <h1>{session.participantLabel}</h1>
      <div className="row" style={{ marginBottom: 6 }}>
        <span className={`badge badge-${session.status}`}>
          {session.status}
        </span>
        <span className="meta">{guide?.title ?? session.guideId}</span>
        <span className="meta">{formatDate(session.startedAt)}</span>
      </div>
      {tags.length > 0 ? (
        <div className="row" style={{ marginBottom: 8 }}>
          {tags.map((t) => (
            <span key={t} className="chip">
              {t}
            </span>
          ))}
        </div>
      ) : null}

      {session.status !== "analyzed" ? (
        <div className="banner banner-info">
          {session.status === "in_progress"
            ? "This interview is still in progress."
            : "Transcript saved; analysis is pending."}
        </div>
      ) : null}

      {session.summaryMd ? (
        <>
          <h2>Summary</h2>
          <MarkdownLite source={session.summaryMd} />
        </>
      ) : null}

      {chapters.length > 0 ? (
        <>
          <h2>Chapters</h2>
          <ul className="list-reset">
            {chapters.map((c) => (
              <li key={c.id} style={{ margin: "6px 0" }}>
                <a href={`#t=${c.tStartMs}`}>
                  <span className="meta">
                    {formatMs(c.tStartMs)}–{formatMs(c.tEndMs)}
                  </span>{" "}
                  {c.title}
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {highlights.length > 0 ? (
        <>
          <h2>Highlights</h2>
          {highlights.map((h) => {
            const seg = segmentById.get(h.segmentId);
            return (
              <div className="card" key={h.id}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <strong>{h.label}</strong>
                  {seg ? (
                    <a href={`#t=${seg.tStartMs}`} className="small">
                      {formatMs(seg.tStartMs)} →
                    </a>
                  ) : null}
                </div>
                <MarkdownLite source={h.whyMd} />
                {seg ? (
                  <p className="muted" style={{ fontStyle: "italic" }}>
                    “{seg.text}”
                  </p>
                ) : null}
              </div>
            );
          })}
        </>
      ) : null}

      <h2>Transcript</h2>
      {transcriptSegments.length === 0 ? (
        <p className="muted">No transcript segments.</p>
      ) : (
        <Transcript segments={transcriptSegments} />
      )}

      <hr className="divider" />
      <p>
        <Link href="/sessions">← All sessions</Link>
      </p>
    </>
  );
}
