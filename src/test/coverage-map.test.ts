import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mapModuleStart } from "./coverage-map.ts";

const PREFIX = "//# sourceMappingURL=data:application/json;base64,";

function encode(map: object): string {
  return Buffer.from(JSON.stringify(map)).toString("base64");
}

void describe("mapModuleStart", () => {
  void it("starts the module at its first line and keeps the rest of the map", () => {
    const code = `const a=1;\n${PREFIX}${encode({ version: 3, sources: ["a.tsx"], mappings: "SAyBQ" })}\n`;
    const fixed = mapModuleStart(code);
    assert.ok(fixed.startsWith(`const a=1;\n${PREFIX}`));
    const encoded = fixed.trimEnd().slice(fixed.indexOf(PREFIX) + PREFIX.length);
    assert.deepEqual(JSON.parse(Buffer.from(encoded, "base64").toString("utf8")), {
      version: 3,
      sources: ["a.tsx"],
      mappings: "AAAA,SAyBQ",
    });
  });

  void it("leaves code without a map alone", () => {
    assert.equal(mapModuleStart("const a = 1;"), "const a = 1;");
  });
});
