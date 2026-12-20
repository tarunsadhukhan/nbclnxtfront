import { describe, it, expect } from "vitest";
import { isSessionEnded } from "./SessionGuard";

const API = "http://x/api";

describe("isSessionEnded", () => {
  it("treats expired / invalid token 401s as session end", () => {
    expect(isSessionEnded(401, { detail: "Token expired" }, `${API}/admin/PortalData/x`)).toBe(true);
    expect(isSessionEnded(401, { detail: "Refresh token expired" })).toBe(true);
    expect(isSessionEnded(401, { detail: "Permission token expired" })).toBe(true);
    expect(isSessionEnded(401, null)).toBe(true);
  });

  it("ignores 401 for a wrong password (Modify Attendance, login)", () => {
    expect(isSessionEnded(401, { detail: "Incorrect password" }, `${API}/hrms/attendance/clear`)).toBe(false);
    expect(isSessionEnded(401, { detail: "whatever" }, `${API}/authRoutes/login`)).toBe(false);
    expect(isSessionEnded(401, { detail: "x" }, `${API}/authRoutes/change-password`)).toBe(false);
  });

  it("only ends the session on token-related 403s", () => {
    expect(isSessionEnded(403, { detail: "No access token cookie provided" })).toBe(true);
    expect(isSessionEnded(403, { detail: "User ID not found in token" })).toBe(true);
    expect(isSessionEnded(403, { detail: "Permission token mismatch" })).toBe(false);
    expect(isSessionEnded(403, { detail: "Invalid password" })).toBe(false);
    expect(isSessionEnded(403, { detail: "You don't have access" })).toBe(false);
  });

  it("ignores other statuses", () => {
    expect(isSessionEnded(400, { detail: "Token expired" })).toBe(false);
    expect(isSessionEnded(500, null)).toBe(false);
    expect(isSessionEnded(200, null)).toBe(false);
  });
});
