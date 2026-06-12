"use client";

/**
 * Text-mode interview client. The server owns moderator state (in the turn
 * route's in-memory Map); this component stays dumb — it just renders the
 * running transcript and shuttles turns back and forth.
 *
 * Lifecycle:
 *  - On mount it POSTs the turn route with participantText: null to fetch the
 *    opener.
 *  - Each send POSTs { participantText } and renders { utterance, done }.
 *  - When done, it auto-finishes (POST /end) and redirects to the session page.
 */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface ChatMsg {
  speaker: "moderator" | "participant";
  text: string;
}

type Phase = "idle" | "waiting" | "ending" | "done";

export function TextClient({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<Phase>("waiting");
  const [error, setError] = useState<string | null>(null);
  const openerRequested = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const busy = phase === "waiting" || phase === "ending";

  async function takeTurn(participantText: string | null) {
    setPhase("waiting");
    setError(null);
    try {
      const res = await fetch(`/api/interview/${sessionId}/turn`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ participantText }),
      });
      const data = (await res.json()) as {
        utterance?: string;
        done?: boolean;
        error?: string;
      };
      if (!res.ok || !data.utterance) {
        throw new Error(data.error ?? `Turn failed (${res.status})`);
      }
      setMessages((m) => [
        ...m,
        { speaker: "moderator", text: data.utterance as string },
      ]);
      if (data.done) {
        await finish();
      } else {
        setPhase("idle");
      }
    } catch (e) {
      setPhase("idle");
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  }

  async function finish() {
    setPhase("ending");
    try {
      await fetch(`/api/interview/${sessionId}/end`, { method: "POST" });
    } catch {
      // The transcript is saved regardless; proceed to the session page.
    }
    setPhase("done");
    router.push(`/sessions/${sessionId}`);
  }

  function send() {
    const text = input.trim();
    if (!text || busy) return;
    setMessages((m) => [...m, { speaker: "participant", text }]);
    setInput("");
    void takeTurn(text);
  }

  // Fetch the opener exactly once on mount.
  useEffect(() => {
    if (openerRequested.current) return;
    openerRequested.current = true;
    void takeTurn(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, phase]);

  return (
    <div>
      <div className="chat">
        {messages.map((m, i) => (
          <div key={i} className={`bubble bubble-${m.speaker}`}>
            {m.text}
          </div>
        ))}
        {phase === "waiting" ? (
          <div className="bubble bubble-moderator muted">…</div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {phase === "ending" || phase === "done" ? (
        <div className="banner banner-info">
          Interview complete — analyzing… redirecting to the session.
        </div>
      ) : (
        <>
          {error ? <div className="banner banner-error">{error}</div> : null}
          <div className="row" style={{ alignItems: "flex-end" }}>
            <textarea
              value={input}
              disabled={busy}
              placeholder="Type your answer, then press Enter…"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn-primary" disabled={busy} onClick={send}>
              Send
            </button>
            <button disabled={busy} onClick={() => void finish()}>
              End interview
            </button>
          </div>
        </>
      )}
    </div>
  );
}
