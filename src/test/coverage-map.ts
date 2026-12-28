/**
 * Corrects the source maps that the line coverage reads.
 *
 * esbuild maps its generated `react/jsx-runtime` import to the first JSX element. Node takes the
 * first mapping as the start of the module, so it reports every line above that element as not run.
 * A mapping of the first generated character to the first line gives the module its real start.
 * Functions keep their own ranges, so code that no test runs stays uncovered.
 */
import { registerHooks } from "node:module";

const INLINE_MAP = /\/\/# sourceMappingURL=data:application\/json;base64,([\w+/=]+)\s*$/u;
const APP_SOURCE = /\/src\/.*\.tsx?$/u;
const START_OF_FILE = "AAAA";

/** Map the first generated character of a module to the first character of its source. */
export function mapModuleStart(code: string): string {
  return code.replace(INLINE_MAP, (comment, encoded: string) => {
    const map = JSON.parse(Buffer.from(encoded, "base64").toString("utf8")) as {
      readonly mappings: string;
    };
    // The segments after it are relative to it, and it is all zeros, so they keep their meaning.
    const fixed = JSON.stringify({ ...map, mappings: `${START_OF_FILE},${map.mappings}` });
    return comment.replace(encoded, Buffer.from(fixed).toString("base64"));
  });
}

registerHooks({
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (!APP_SOURCE.test(url.split("?")[0] ?? "") || result.source == null) {
      return result;
    }
    const code =
      typeof result.source === "string"
        ? result.source
        : Buffer.from(result.source as Uint8Array).toString("utf8");
    return { ...result, source: mapModuleStart(code) };
  },
});
