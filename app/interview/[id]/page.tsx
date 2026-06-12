/**
 * Interview shell (server component). Loads the session and its guide, then
 * picks the client based on ?mode: voice → voice-client (experimental), else
 * text-client. If the session isn't in progress, we don't re-open the
 * interview — we link to its session detail page instead.
 */

import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession, getGuide } from "@/lib/db/queries";
import { findGuide } from "@/lib/moderator/guide";
import { TextClient } from "./text-client";
import { VoiceClient } from "./voice-client";

export const dynamic = "force-dynamic";

export default async function InterviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { id } = await params;
  const { mode } = await searchParams;

  const session = await getSession(id);
  if (!session) notFound();

  const guide =
    (await getGuide(session.guideId)) ?? findGuide(session.guideId) ?? null;
  if (!guide) notFound();

  if (session.status !== "in_progress") {
    return (
      <>
        <h1>{guide.title}</h1>
        <div className="banner banner-info">
          This interview is already {session.status}. You can review it on its
          session page.
        </div>
        <p>
          <Link className="btn-primary btn" href={`/sessions/${id}`}>
            View session →
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>{guide.title}</h1>
      <p className="muted">{guide.goal}</p>
      {mode === "voice" ? (
        <VoiceClient sessionId={id} />
      ) : (
        <TextClient sessionId={id} />
      )}
    </>
  );
}
