/**
 * Sessions list (server component). Lists every session with participant
 * label, guide title, status badge, and start date, linking to the detail
 * page. force-dynamic because session data changes at runtime.
 */

import Link from "next/link";
import { listSessions, getGuide } from "@/lib/db/queries";
import { findGuide } from "@/lib/moderator/guide";

export const dynamic = "force-dynamic";

function formatDate(s: string): string {
  // SQLite datetime('now') is UTC without a suffix; show date + UTC time.
  const iso = /[zZ]$/.test(s) ? s : s.replace(" ", "T") + "Z";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return s;
  return d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export default async function SessionsPage() {
  // Only surface finished interviews. Abandoned/in-progress sessions (someone
  // clicked "start" and left) carry no insight and would clutter the
  // reviewer-facing list, so they're hidden here.
  const sessions = (await listSessions()).filter(
    (s) => s.status !== "in_progress",
  );

  const guideTitle = new Map<string, string>();
  async function titleFor(guideId: string): Promise<string> {
    const cached = guideTitle.get(guideId);
    if (cached !== undefined) return cached;
    const g = (await getGuide(guideId)) ?? findGuide(guideId) ?? null;
    const title = g?.title ?? guideId;
    guideTitle.set(guideId, title);
    return title;
  }

  const rows = await Promise.all(
    sessions.map(async (s) => ({
      session: s,
      title: await titleFor(s.guideId),
    })),
  );

  return (
    <>
      <h1>Sessions</h1>
      <p className="muted">
        Every completed interview, auto-analyzed into a searchable session.
      </p>

      {rows.length === 0 ? (
        <div className="card">
          <p className="muted">
            No sessions yet. Start one from the{" "}
            <Link href="/">home page</Link>.
          </p>
        </div>
      ) : (
        rows.map(({ session: s, title }) => (
          <Link
            key={s.id}
            href={`/sessions/${s.id}`}
            className="card"
            style={{ display: "block", color: "inherit" }}
          >
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>{s.participantLabel}</strong>
              <span className={`badge badge-${s.status}`}>{s.status}</span>
            </div>
            <div className="meta">{title}</div>
            <div className="meta">{formatDate(s.startedAt)}</div>
          </Link>
        ))
      )}
    </>
  );
}
