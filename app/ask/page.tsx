/**
 * Ask page (server shell). The interactive question box + cited answer lives in
 * the AskClient island; this shell just frames it.
 */

import { AskClient } from "./ask-client";

export default function AskPage() {
  return (
    <>
      <h1>Ask the repository</h1>
      <p className="muted">
        Ask a natural-language question across every interview. The answer is
        synthesized from real participant quotes, and every claim cites the
        exact transcript moment it came from.
      </p>
      <AskClient />
    </>
  );
}
