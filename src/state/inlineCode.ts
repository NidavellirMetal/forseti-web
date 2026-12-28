/** Split rule text into plain text and code spans. The result is data, so no HTML is involved. */

/** One part of a text with inline code. */
export interface InlinePart {
  readonly kind: "text" | "code";
  readonly value: string;
}

// A run of backticks closes at the next run of the same length, as in Markdown.
const CODE_SPAN = /(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/gsu;

/** Split `text` at its Markdown code spans. A backtick without a partner stays text. */
export function splitInlineCode(text: string): readonly InlinePart[] {
  const parts: InlinePart[] = [];
  let end = 0;
  for (const match of text.matchAll(CODE_SPAN)) {
    if (match.index > end) {
      parts.push({ kind: "text", value: text.slice(end, match.index) });
    }
    parts.push({ kind: "code", value: match[2] ?? "" });
    end = match.index + match[0].length;
  }
  if (end < text.length) {
    parts.push({ kind: "text", value: text.slice(end) });
  }
  return parts;
}
