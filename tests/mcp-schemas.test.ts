/**
 * Token-free tests for the MCP tool input schemas and metadata. These guard
 * the agent-facing contract: schemas validate the right inputs and reject bad
 * ones, and every tool has a non-trivial, action-oriented description. We do
 * NOT spin up the Next route here — only the pure tool defs.
 */

import { describe, it, expect } from "vitest";
import {
  tools,
  listSessionsTool,
  getSessionTool,
  searchRepositoryTool,
  askRepositoryTool,
  getEvalResultsTool,
} from "@/lib/mcp/tools";

describe("tool metadata", () => {
  it("exposes exactly the 5 expected tools", () => {
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        "ask_repository",
        "get_eval_results",
        "get_session",
        "list_sessions",
        "search_repository",
      ],
    );
  });

  it("every tool has a non-trivially long description", () => {
    for (const t of tools) {
      expect(t.description.length).toBeGreaterThan(80);
    }
  });
});

describe("list_sessions schema", () => {
  it("accepts empty input", () => {
    expect(listSessionsTool.inputSchema.safeParse({}).success).toBe(true);
  });
});

describe("get_eval_results schema", () => {
  it("accepts empty input", () => {
    expect(getEvalResultsTool.inputSchema.safeParse({}).success).toBe(true);
  });
});

describe("get_session schema", () => {
  it("accepts a valid session_id", () => {
    const r = getSessionTool.inputSchema.safeParse({ session_id: "s1" });
    expect(r.success).toBe(true);
  });

  it("rejects missing session_id", () => {
    expect(getSessionTool.inputSchema.safeParse({}).success).toBe(false);
  });

  it("rejects empty-string session_id", () => {
    expect(
      getSessionTool.inputSchema.safeParse({ session_id: "" }).success,
    ).toBe(false);
  });
});

describe("search_repository schema", () => {
  it("accepts a query with default top_k omitted", () => {
    expect(
      searchRepositoryTool.inputSchema.safeParse({ query: "pricing" }).success,
    ).toBe(true);
  });

  it("accepts a valid top_k in range", () => {
    expect(
      searchRepositoryTool.inputSchema.safeParse({ query: "x", top_k: 10 })
        .success,
    ).toBe(true);
  });

  it("rejects top_k: 0", () => {
    expect(
      searchRepositoryTool.inputSchema.safeParse({ query: "x", top_k: 0 })
        .success,
    ).toBe(false);
  });

  it("rejects top_k: 50", () => {
    expect(
      searchRepositoryTool.inputSchema.safeParse({ query: "x", top_k: 50 })
        .success,
    ).toBe(false);
  });

  it("rejects an empty-string query", () => {
    expect(
      searchRepositoryTool.inputSchema.safeParse({ query: "" }).success,
    ).toBe(false);
  });
});

describe("ask_repository schema", () => {
  it("accepts a valid question", () => {
    expect(
      askRepositoryTool.inputSchema.safeParse({ question: "why?" }).success,
    ).toBe(true);
  });

  it("rejects an empty-string question", () => {
    expect(
      askRepositoryTool.inputSchema.safeParse({ question: "" }).success,
    ).toBe(false);
  });
});
