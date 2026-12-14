import { expect, test } from "vitest";
import { withoutSecrets } from "./kept-logs.ts";

test("a log kept by CI holds none of the run's keys and tokens, whole or within one another (Q818)", () => {
  const env = {
    GH_TOKEN: "ghs_0123456789abcdef",
    ACTIONS_RUNTIME_TOKEN: "ghs_0123456789abcdef.longer",
    GEMINI_API_KEY: "made-up-key-value",
    PATH: "/usr/bin:/bin",
    SHORT_KEY: "dark",
    EMPTY_TOKEN: "",
  };
  const log =
    "PATH /usr/bin:/bin dark ghs_0123456789abcdef.longer then ghs_0123456789abcdef, made-up-key-value twice: made-up-key-value";
  expect(withoutSecrets(log, env)).toBe(
    "PATH /usr/bin:/bin dark [ACTIONS_RUNTIME_TOKEN] then [GH_TOKEN], [GEMINI_API_KEY] twice: [GEMINI_API_KEY]",
  );
  expect(withoutSecrets(log, {})).toBe(log);
});
