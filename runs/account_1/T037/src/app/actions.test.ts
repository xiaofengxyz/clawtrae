import { describe, it, expect, beforeEach, vi } from "vitest";
import { initDemoSession, handleSwitchTeam, handleLogout, getProtectedAction } from "./actions";
import * as portalSession from "../lib/portal-session";

// Mock the portal session module
vi.mock("../lib/portal-session", () => ({
  setPortalSession: vi.fn(),
  clearPortalSession: vi.fn(),
  requirePortalSession: vi.fn(),
  switchTeam: vi.fn(),
  requirePermission: vi.fn(),
  logAuditEvent: vi.fn(),
  TeamSwitchError: class TeamSwitchError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "TeamSwitchError";
    }
  },
  PermissionError: class PermissionError extends Error {
    permission: string;
    teamId?: string;
    constructor(message: string, permission: string, teamId?: string) {
      super(message);
      this.name = "PermissionError";
      this.permission = permission;
      this.teamId = teamId;
    }
  },
  SessionError: class SessionError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "SessionError";
    }
  },
}));

describe("Server Actions Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("initDemoSession", () => {
    it("should initialize demo session", async () => {
      const result = await initDemoSession();
      expect(portalSession.setPortalSession).toHaveBeenCalled();
      expect(portalSession.logAuditEvent).toHaveBeenCalledWith("session_initialized", { isDemo: true });
      expect(result.user.email).toBe("partner@example.com");
      expect(result.permissions).toContain("view_tickets");
    });
  });

  describe("handleSwitchTeam", () => {
    it("should handle successful team switch", async () => {
      const mockSession = { currentTeam: { id: "team_789", name: "Beta Solutions" } };
      (portalSession.switchTeam as any).mockResolvedValue(mockSession);
      
      const result = await handleSwitchTeam("team_789");
      expect(portalSession.switchTeam).toHaveBeenCalledWith("team_789");
      expect(result).toEqual(mockSession);
    });

    it("should return error for invalid team switch", async () => {
      const error = new portalSession.TeamSwitchError("Team not found");
      (portalSession.switchTeam as any).mockRejectedValue(error);
      
      const result = await handleSwitchTeam("invalid_team");
      expect(result).toEqual({ error: "Team not found" });
    });
  });

  describe("handleLogout", () => {
    it("should log audit event and clear session", async () => {
      await handleLogout();
      expect(portalSession.logAuditEvent).toHaveBeenCalledWith("session_logout");
      expect(portalSession.clearPortalSession).toHaveBeenCalled();
    });
  });

  describe("getProtectedAction", () => {
    it("should execute successfully with valid session and permission", async () => {
      const mockSession = { currentTeam: { id: "team_456", name: "Alpha Partners" } };
      (portalSession.requirePortalSession as any).mockResolvedValue(mockSession);
      (portalSession.requirePermission as any).mockResolvedValue(undefined);
      
      const result = await getProtectedAction();
      expect(result).toEqual({ success: true, team: mockSession.currentTeam });
      expect(portalSession.logAuditEvent).toHaveBeenCalledWith("protected_action_executed");
    });

    it("should return error when no session", async () => {
      const error = new portalSession.SessionError("Session not found");
      (portalSession.requirePortalSession as any).mockRejectedValue(error);
      
      const result = await getProtectedAction();
      expect(result).toEqual({ error: "Please sign in first" });
    });

    it("should return error when no permission", async () => {
      const mockSession = { currentTeam: { id: "team_456", name: "Alpha Partners" } };
      const error = new portalSession.PermissionError("Permission denied", "view_tickets", "team_456");
      (portalSession.requirePortalSession as any).mockResolvedValue(mockSession);
      (portalSession.requirePermission as any).mockRejectedValue(error);
      
      const result = await getProtectedAction();
      expect(result).toEqual({ error: "Not authorized: Permission denied" });
    });
  });
});
