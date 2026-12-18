import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { allowedEndpoint } = await import("@/lib/push/server");

describe("allowedEndpoint", () => {
  it("lässt echte Push-Dienste zu", () => {
    for (const e of ["https://fcm.googleapis.com/fcm/send/abc", "https://web.push.apple.com/QAB", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=1"])
      expect(allowedEndpoint(e, "")).toBe(true);
  });
  it("blockt beliebige Adressen, http und Tricks mit Subdomains", () => {
    for (const e of ["https://evil.example/push", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x", "https://169.254.169.254/latest", "kein-url"])
      expect(allowedEndpoint(e, "")).toBe(false);
  });
  it("erlaubt Test-Hosts nur ausdrücklich", () => {
    expect(allowedEndpoint("https://localhost:4599/push/a", "")).toBe(false);
    expect(allowedEndpoint("https://localhost:4599/push/a", "localhost:4599")).toBe(true);
  });
});
