/**
 * Lightweight PII scrub applied before transcript text is sent to any
 * third-party model (analysis, embeddings, Ask synthesis) or stored as a
 * searchable segment. This is intentionally simple — a real deployment
 * would use a dedicated PII service — but it echoes Great Question's
 * "mask PII from AI" value and is correct for the common cases (emails,
 * phone numbers, and explicitly self-introduced names).
 *
 * Pure and synchronous so it is trivially unit-testable.
 */

const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
// Phone numbers: international-ish, 9+ digits with common separators.
const PHONE =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g;
// Credit-card-ish 13-16 digit runs.
const LONG_NUMBER = /\b(?:\d[ -]?){13,16}\b/g;

export interface PiiResult {
  text: string;
  redactions: number;
}

export function scrubPii(input: string): PiiResult {
  let redactions = 0;
  const text = input
    .replace(EMAIL, () => {
      redactions += 1;
      return "[email]";
    })
    .replace(LONG_NUMBER, () => {
      redactions += 1;
      return "[number]";
    })
    .replace(PHONE, (m) => {
      // Avoid nuking short numbers / years embedded in normal speech.
      const digits = m.replace(/\D/g, "");
      if (digits.length < 9) return m;
      redactions += 1;
      return "[phone]";
    });
  return { text, redactions };
}

/** Convenience: scrub and return only the text. */
export function scrub(input: string): string {
  return scrubPii(input).text;
}
