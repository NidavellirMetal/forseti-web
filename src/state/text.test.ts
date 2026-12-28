import assert from "node:assert/strict";
import { describe, it } from "node:test";

import * as fc from "fast-check";

import { splitInlineCode } from "./inlineCode.ts";
import { guardrailPath, httpsUrl, repoPath } from "./paths.ts";
import {
  deviationsReducer,
  INITIAL_DEVIATIONS_STATE,
  parseDeviationsQuery,
  parseRepoDetailQuery,
  parseReposQuery,
  parseRoute,
  serializeRepoDetailQuery,
  serializeReposQuery,
  type RepoSort,
} from "./reducer.ts";

void describe("splitInlineCode", () => {
  void it("finds code spans and leaves the rest as text", () => {
    assert.deepEqual(splitInlineCode("Run `npm ci` first"), [
      { kind: "text", value: "Run " },
      { kind: "code", value: "npm ci" },
      { kind: "text", value: " first" },
    ]);
    assert.deepEqual(splitInlineCode("``a ` b``"), [{ kind: "code", value: "a ` b" }]);
    assert.deepEqual(splitInlineCode("one ` alone"), [{ kind: "text", value: "one ` alone" }]);
    assert.deepEqual(splitInlineCode(""), []);
  });

  void it("never loses or adds a character, apart from the backticks", async () => {
    const text = fc
      .array(fc.constantFrom("`", "``", "a", "<b>", " ", "\n", "&"), { maxLength: 40 })
      .map((parts) => parts.join(""));
    await fc.assert(
      fc.property(text, (input) => {
        const joined = splitInlineCode(input)
          .map((part) => part.value)
          .join("");
        assert.equal(joined.replaceAll("`", ""), input.replaceAll("`", ""));
      }),
    );
  });

  void it("returns text without backticks unchanged", async () => {
    await fc.assert(
      fc.property(fc.string({ minLength: 1 }), (raw) => {
        const input = raw.replaceAll("`", "x");
        assert.deepEqual(splitInlineCode(input), [{ kind: "text", value: input }]);
      }),
    );
  });
});

void describe("in-app addresses", () => {
  void it("leads back to the same rule for every ID and version", async () => {
    await fc.assert(
      fc.property(
        fc.string({ minLength: 1 }).filter((gid) => gid.isWellFormed()),
        fc.option(fc.stringMatching(/^[a-z0-9.+&#%-]{1,12}$/), { nil: null }),
        (gid, version) => {
          const url = new URL(guardrailPath(gid, version), "https://forseti.test");
          // A browser resolves "." and ".." before the app sees them.
          fc.pre(!/^\.{1,2}$/u.test(gid));
          assert.deepEqual(parseRoute(url.pathname, url.search), {
            page: "guardrailDetail",
            gid,
            version,
          });
        },
      ),
    );
  });

  void it("encodes both parts of a repository name", () => {
    assert.equal(repoPath("own er/na#me"), "/repos/own%20er/na%23me");
  });

  void it("accepts only https links from the API", () => {
    assert.equal(httpsUrl("https://example.test/a"), "https://example.test/a");
    for (const bad of ["javascript:alert(1)", "http://example.test", "", null, undefined]) {
      assert.equal(httpsUrl(bad), null);
    }
  });

  void it("does not show an unrelated page for an unknown address", () => {
    for (const path of ["/nope", "/repos/a", "/repos/a/b/c", "/guardrails/a/b", "/admin"]) {
      assert.deepEqual(parseRoute(path), { page: "notFound" });
    }
  });
});

void describe("list and report state in the URL", () => {
  void it("round-trips the repository filter", async () => {
    const sorts = fc.constantFrom<RepoSort>("name", "deviations", "findings", "recent");
    await fc.assert(
      fc.property(fc.stringMatching(/^[a-z0-9/_-]{0,16}$/), sorts, (q, sort) => {
        assert.deepEqual(parseReposQuery(serializeReposQuery({ q, sort })), { q, sort });
      }),
    );
    assert.equal(parseReposQuery("?sort=other").sort, "name");
  });

  void it("round-trips the open and compared reports, and ignores a bad number", async () => {
    const id = fc.option(fc.integer({ min: 1, max: 1_000_000 }), { nil: null });
    await fc.assert(
      fc.property(id, id, id, (report, base, target) => {
        const state = { report, base, target };
        assert.deepEqual(parseRepoDetailQuery(serializeRepoDetailQuery(state)), state);
      }),
    );
    assert.deepEqual(parseRepoDetailQuery("?report=-1&base=1e3&target=abc"), {
      report: null,
      base: null,
      target: null,
    });
  });

  void it("turns a review finding into its tab, so two filters cannot contradict", () => {
    const fromUrl = parseDeviationsQuery("?finding=review_expired");
    assert.equal(fromUrl.tab, "review_expired");
    assert.equal(fromUrl.finding, null);
    const both = parseDeviationsQuery("?tab=review_due_30d&finding=review_expired");
    assert.equal(both.tab, "review_due_30d");
    assert.equal(both.finding, null);
    const chosen = deviationsReducer(INITIAL_DEVIATIONS_STATE, {
      type: "setFinding",
      finding: "review_due_30d",
    });
    assert.equal(chosen.tab, "review_due_30d");
    assert.equal(chosen.finding, null);
  });
});
