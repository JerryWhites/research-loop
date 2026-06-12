"use client";

/**
 * Start-interview client island used on the landing page. Holds the
 * participant-label input and two start buttons; both POST /api/sessions to
 * mint a session, then navigate to the interview shell (voice appends
 * ?mode=voice). Kept tiny so the rest of the landing page stays a server
 * component.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";

const DEFAULT_LABEL = "Anonymous participant";

export function StartInterview({ guideId }: { guideId: string }) {
  const router = useRouter();
  const [label, setLabel] = useState(DEFAULT_LABEL);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(mode: "text" | "voice") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          guideId,
          participantLabel: label.trim() || DEFAULT_LABEL,
          mode,
        }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        throw new Error(data.error ?? `Failed to start (${res.status})`);
      }
      const suffix = mode === "voice" ? "?mode=voice" : "";
      router.push(`/interview/${data.id}${suffix}`);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Failed to start interview");
    }
  }

  return (
    <div>
      <label htmlFor={`label-${guideId}`}>Your name or label</label>
      <input
        id={`label-${guideId}`}
        type="text"
        value={label}
        disabled={busy}
        onChange={(e) => setLabel(e.target.value)}
        placeholder={DEFAULT_LABEL}
      />
      <div className="row" style={{ marginTop: 10 }}>
        <button
          className="btn-primary"
          disabled={busy}
          onClick={() => start("text")}
        >
          {busy ? "Starting…" : "Text interview"}
        </button>
        <button disabled={busy} onClick={() => start("voice")}>
          Voice interview (experimental)
        </button>
      </div>
      {error ? <p className="banner banner-error">{error}</p> : null}
    </div>
  );
}
