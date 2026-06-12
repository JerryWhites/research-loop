"use client";

/**
 * Client wrapper around the transcript list. It is the citation deep-link
 * target: on mount and on every hashchange it parses `#t=<ms>` and scrolls the
 * matching segment into view with a temporary highlight. This is demoed in the
 * video, so the matching must be forgiving — an exact `t-<ms>` id wins, else we
 * pick the segment with the greatest data-start-ms <= the requested ms.
 */

import { useEffect, useRef } from "react";

export interface TranscriptSegment {
  id: string;
  speaker: "moderator" | "participant";
  text: string;
  tStartMs: number;
}

export function Transcript({ segments }: { segments: TranscriptSegment[] }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    function focusFromHash() {
      const m = /#t=(\d+)/.exec(window.location.hash);
      if (!m) return;
      const target = Number(m[1]);

      // Exact id match first.
      let el = root!.querySelector<HTMLElement>(
        `[id="t-${target}"]`,
      );

      // Else greatest data-start-ms <= target.
      if (!el) {
        let best: HTMLElement | null = null;
        let bestMs = -1;
        const nodes = root!.querySelectorAll<HTMLElement>("[data-start-ms]");
        nodes.forEach((node) => {
          const ms = Number(node.dataset.startMs);
          if (!Number.isNaN(ms) && ms <= target && ms > bestMs) {
            bestMs = ms;
            best = node;
          }
        });
        el = best;
      }

      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.classList.remove("segment-flash");
      // Force reflow so the animation can replay on repeated clicks.
      void el.offsetWidth;
      el.classList.add("segment-flash");
      window.setTimeout(() => el?.classList.remove("segment-flash"), 2100);
    }

    focusFromHash();
    window.addEventListener("hashchange", focusFromHash);
    return () => window.removeEventListener("hashchange", focusFromHash);
  }, []);

  return (
    <div ref={rootRef}>
      {segments.map((s) => (
        <div
          key={s.id}
          id={`t-${s.tStartMs}`}
          data-start-ms={s.tStartMs}
          className={`segment segment-${s.speaker}`}
        >
          <div className="speaker">{s.speaker}</div>
          <div>{s.text}</div>
        </div>
      ))}
    </div>
  );
}
