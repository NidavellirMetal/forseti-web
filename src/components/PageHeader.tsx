import type { ReactNode } from "react";

/** Page title with one line that says what the page is for. */
export function PageHeader({
  title,
  intro,
  "data-testid": testId,
}: {
  readonly title: string;
  readonly intro: string;
  readonly "data-testid": string;
}): ReactNode {
  return (
    <header className="page-header">
      <h1 data-testid={testId}>{title}</h1>
      <p className="muted">{intro}</p>
    </header>
  );
}
