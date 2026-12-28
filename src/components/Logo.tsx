import type { ReactNode } from "react";

const VIEW_BOX = "0 0 32 32";
const SHIELD = "M16 1.5 28.5 5.7v9.6c0 7.4-5 12.6-12.5 15.2C8.5 27.9 3.5 22.7 3.5 15.3V5.7Z";
const SCALES =
  "M16 7.3v15.4M11.8 23.4h8.4M8.8 10.6h14.4M8.8 10.6 6 16.6M8.8 10.6l2.8 6M23.2 10.6l-2.8 6M23.2 10.6l2.8 6";
const PANS = "M5.4 16.6h6.8a3.4 2.7 0 0 1-6.8 0ZM19.8 16.6h6.8a3.4 2.7 0 0 1-6.8 0Z";

/** Scales of justice in a shield: Forseti is the Norse god who settles disputes. */
export function Logo(): ReactNode {
  return (
    <svg className="logo" viewBox={VIEW_BOX} aria-hidden="true" focusable="false">
      <path className="logo-shield" d={SHIELD} />
      <path className="logo-scales" d={SCALES} />
      <path className="logo-pans" d={PANS} />
    </svg>
  );
}
