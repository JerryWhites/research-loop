/**
 * Token-free unit tests for lib/pii.ts. These assert the ACTUAL behavior of the
 * scrubber (not an idealized one): emails, international (+420…) and US phone
 * formats, and long credit-card-ish digit runs are redacted, while ordinary
 * speech containing short numbers ("5 days", "v15", a bare year) passes through
 * untouched. The scrub runs before any transcript text reaches a third-party
 * model, so under-redaction (a leaked email/phone) is the failure that matters.
 */

import { describe, expect, it } from "vitest";
import { scrub, scrubPii } from "@/lib/pii";

describe("email redaction", () => {
  it("redacts an email address", () => {
    const { text, redactions } = scrubPii("reach me at jane.doe@example.com");
    expect(text).toBe("reach me at [email]");
    expect(redactions).toBe(1);
  });

  it("redacts emails with plus-addressing and subdomains", () => {
    expect(scrub("ping a+b@mail.corp.example.co")).toBe("ping [email]");
  });
});

describe("phone redaction", () => {
  it("redacts an international +420 number", () => {
    expect(scrub("call +420 123 456 789 anytime")).toBe("call [phone] anytime");
  });

  it("redacts a US number with parens", () => {
    expect(scrub("dial (415) 555-0132 now")).toBe("dial [phone] now");
  });

  it("redacts a US number with dashes", () => {
    expect(scrub("dial 415-555-0132 now")).toBe("dial [phone] now");
  });
});

describe("long digit-run redaction", () => {
  it("redacts a 16-digit card-like run", () => {
    // The redacted token replaces the whole run (the trailing separator is
    // consumed by the match — fine, the original digits are gone either way).
    expect(scrub("card 4111 1111 1111 1111 here")).toContain("[number]");
    expect(scrub("card 4111 1111 1111 1111 here")).not.toMatch(/\d/);
  });
});

describe("ordinary text passes through untouched", () => {
  it("leaves short numbers in normal speech alone", () => {
    const samples = [
      "I built it in 5 days",
      "we shipped on Next.js v15",
      "the year 2026 and 8 minutes",
      "from 10 to 11 with 3 people",
    ];
    for (const s of samples) {
      const { text, redactions } = scrubPii(s);
      expect(text).toBe(s);
      expect(redactions).toBe(0);
    }
  });

  it("does not mangle a clock timestamp like 12:30", () => {
    expect(scrub("we met at 12:30 and again at 3:15")).toBe(
      "we met at 12:30 and again at 3:15",
    );
  });

  it("is a no-op on text with no PII", () => {
    const s = "synthesis is the most painful part of research";
    expect(scrub(s)).toBe(s);
  });
});
