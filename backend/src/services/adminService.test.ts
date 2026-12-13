import { describe, expect, test } from "vitest";

import { getStore } from "../persistence";
import { getAdminStats, userHasGoogleSso } from "./adminService";

describe("userHasGoogleSso", () => {
  test("counts explicit google provider", () => {
    expect(userHasGoogleSso({ ssoProviders: ["google"] })).toBe(true);
  });

  test("does not count microsoft-only", () => {
    expect(userHasGoogleSso({ ssoProviders: ["microsoft"], passwordUserChosen: false })).toBe(false);
  });

  test("legacy SSO placeholder password", () => {
    expect(userHasGoogleSso({ passwordUserChosen: false })).toBe(true);
  });

  test("password account", () => {
    expect(userHasGoogleSso({ passwordUserChosen: true, passwordHashB64: "x".repeat(100) })).toBe(false);
  });
});

describe("getAdminStats invitations", () => {
  test("invitesSent matches inviteLog length not collaborators", () => {
    const store = getStore();
    store.collaborators = { a: [{}, {}, {}] };
    store.inviteLog = [{ toEmail: "x@y.z" }, { toEmail: "a@b.c" }];
    store.users = store.users ?? {};
    const stats = getAdminStats();
    expect(stats.invitesSent).toBe(2);
  });
});
