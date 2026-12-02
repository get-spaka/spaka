import { expect, test } from "vitest";
import { systemOf } from "./platform";

const SAFARI_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";
const CHROME_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

test("a Mac is Apple silicon unless the browser says its processor is Intel", () => {
  expect(systemOf(SAFARI_MAC)).toBe("mac");
  expect(systemOf(SAFARI_MAC, { platform: "macOS", architecture: "arm" })).toBe("mac");
  expect(systemOf(SAFARI_MAC, { platform: "macOS", architecture: "x86" })).toBe("mac-intel");
});

test("Windows, Linux, phones and the rest", () => {
  expect(systemOf(CHROME_WINDOWS)).toBe("windows");
  expect(systemOf("Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0")).toBe("linux");
  expect(systemOf("Mozilla/5.0 (X11; CrOS x86_64 16002.0.0)")).toBe("linux");
  expect(systemOf("Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15")).toBe("phone");
  expect(systemOf("Mozilla/5.0 (Linux; Android 16; Pixel 9)")).toBe("phone");
  expect(systemOf("curl/8.7.1")).toBe("other");
});
