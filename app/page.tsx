/**
 * Landing page. One-paragraph pitch, a card per default guide with text/voice
 * start buttons (delegated to the StartInterview client component), and the
 * MCP add command. Server component — the only interactive bit (the start
 * form) is isolated in a client island.
 */

import Link from "next/link";
import { DEFAULT_GUIDES } from "@/lib/moderator/guide";
import { config } from "@/lib/env";
import { StartInterview } from "./start-interview";

export default function HomePage() {
  const mcpAdd = `claude mcp add --transport http loop ${config.publicBaseUrl()}/api/mcp`;

  return (
    <>
      <h1>research-loop</h1>
      <p className="lede">
        An AI moderator runs an interview from a discussion guide, then every
        session is auto-analyzed into a summary, chapters, highlights and tags
        — and folded into a semantically searchable repository whose answers
        cite the exact transcript moment. The same repository is exposed over
        MCP, so an agent can query it directly.
      </p>

      <h2>Start an interview</h2>
      {DEFAULT_GUIDES.map((g) => (
        <div className="card" key={g.id}>
          <h3>{g.title}</h3>
          <p className="muted">{g.goal}</p>
          <p className="small muted">Target: about {g.targetMinutes} minutes</p>
          <StartInterview guideId={g.id} />
        </div>
      ))}

      <hr className="divider" />

      <h2>Explore the repository</h2>
      <p className="row">
        <Link className="btn" href="/sessions">
          Browse sessions →
        </Link>
        <Link className="btn" href="/ask">
          Ask the repository →
        </Link>
      </p>

      <h2>Query it from an agent (MCP)</h2>
      <p className="muted">
        The repository is itself a Model Context Protocol server. Add it to
        Claude Code and ask it questions directly:
      </p>
      <pre>
        <code>{mcpAdd}</code>
      </pre>
    </>
  );
}
