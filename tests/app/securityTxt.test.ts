import { describe, expect, it } from "vitest";
import { GET } from "@/app/.well-known/security.txt/route";

describe("security.txt", () => {
  it("sends security reports privately, not to public issues", async () => {
    delete process.env.SECURITY_CONTACT;
    process.env.NEXT_PUBLIC_REPO_URL = "https://github.com/ruzzidanali/kl-transit-map";
    const text = await GET().text();
    expect(text).toContain("Contact: https://github.com/ruzzidanali/kl-transit-map/security/advisories/new");
    expect(text).not.toContain("/issues");
  });
});
