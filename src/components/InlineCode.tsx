import type { ReactNode } from "react";

import { splitInlineCode } from "../state/inlineCode.ts";

/** Text whose Markdown code spans show as code. React escapes every part, so no HTML gets through. */
export function InlineCode({ text }: { readonly text: string }): ReactNode {
  return splitInlineCode(text).map((part, index) =>
    part.kind === "code" ? <code key={index}>{part.value}</code> : part.value,
  );
}
