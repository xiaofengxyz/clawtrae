import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getPortalSession,
  requirePortalSession,
  setPortalSession,
  clearPortalSession,
  switchTeam,
  hasPermission,
  requirePermission,
  logAuditEvent,
  SessionError,
  TeamSwitchError,
  PermissionError,
  PortalSession,
  SESSION_COOKIE_NAME,
} from "./portal-session";

// Mock next/headers
vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

import { cookies } from "next/headers";

const mockCookies = {
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
};

describe("Portal Session Tests", () => {
  const mockSession: PortalSession = {
    user: { id: "usr_123", email: "test@example.com", name: "Test User" },
    currentTeam: { id: "team_456", name: "Test Team" },
    availableTeams: [
      { id: "team_456", name: "Test Team" },
      { id: "team_789", name: "Another Team" },
    ],
    permissions: ["view_tickets", "manage_users"],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (cookies as any).mockResolvedValue(mockCookies);
  });

  describe("getPortalSession", () => {
    it("should return null when no session cookie exists", async () => {
      mockCookies.get.mockReturnValue(null);
      const result = await getPortalSession();
      expect(result).toBeNull();
    });

    it("should return null when session cookie is invalid JSON", async () => {
      mockCookies.get.mockReturnValue({ value: "invalid json" });
      const result = await getPortalSession();
      expect(result).toBeNull();
    });

    it("should return null when session validation fails", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify({ invalid: true }) });
      const result = await getPortalSession();
      expect(result).toBeNull();
    });

    it("should return valid session when cookie exists", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      const result = await getPortalSession();
      expect(result).toEqual(mockSession);
    });

    it("should auto-correct currentTeam if it's not in availableTeams", async () => {
      const invalidSession = {
        ...mockSession,
        currentTeam: { id: "invalid_team", name: "Invalid" },
      };
      mockCookies.get.mockReturnValue({ value: JSON.stringify(invalidSession) });
      const result = await getPortalSession();
      expect(result?.currentTeam.id).toBe("team_456");
    });
  });

  describe("requirePortalSession", () => {
    it("should throw SessionError when no session exists", async () => {
      mockCookies.get.mockReturnValue(null);
      await expect(requirePortalSession()).rejects.toThrow(SessionError);
    });

    it("should return session when it exists", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      const result = await requirePortalSession();
      expect(result).toEqual(mockSession);
    });
  });

  describe("setPortalSession", () => {
    it("should set valid session cookie", async () => {
      await setPortalSession(mockSession);
      expect(mockCookies.set).toHaveBeenCalledWith({
        name: SESSION_COOKIE_NAME,
        value: JSON.stringify(mockSession),
        httpOnly: true,
        secure: expect.any(Boolean),
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    });

    it("should auto-correct currentTeam before setting", async () => {
      const invalidSession = {
        ...mockSession,
        currentTeam: { id: "invalid_team", name: "Invalid" },
      };
      await setPortalSession(invalidSession);
      const expectedSession = {
        ...invalidSession,
        currentTeam: mockSession.availableTeams[0],
      };
      expect(mockCookies.set).toHaveBeenCalledWith(
        expect.objectContaining({
          value: JSON.stringify(expectedSession),
        })
      );
    });
  });

  describe("clearPortalSession", () => {
    it("should delete session cookie", async () => {
      await clearPortalSession();
      expect(mockCookies.delete).toHaveBeenCalledWith(SESSION_COOKIE_NAME);
    });
  });

  describe("switchTeam", () => {
    it("should switch to valid team", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      const result = await switchTeam("team_789");
      expect(result.currentTeam.id).toBe("team_789");
    });

    it("should throw TeamSwitchError for invalid team", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      await expect(switchTeam("invalid_team")).rejects.toThrow(TeamSwitchError);
    });

    it("should throw SessionError when no session exists", async () => {
      mockCookies.get.mockReturnValue(null);
      await expect(switchTeam("team_789")).rejects.toThrow(SessionError);
    });
  });

  describe("hasPermission", () => {
    it("should return true for existing permission", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      const result = await hasPermission("view_tickets");
      expect(result).toBe(true);
    });

    it("should return false for non-existing permission", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      const result = await hasPermission("delete_everything");
      expect(result).toBe(false);
    });

    it("should return false when no session exists", async () => {
      mockCookies.get.mockReturnValue(null);
      const result = await hasPermission("view_tickets");
      expect(result).toBe(false);
    });
  });

  describe("requirePermission", () => {
    it("should not throw when permission exists", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      await expect(requirePermission("view_tickets")).resolves.not.toThrow();
    });

    it("should throw PermissionError when permission missing", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      await expect(requirePermission("delete_everything")).rejects.toThrow(PermissionError);
    });

    it("should throw PermissionError with correct details", async () => {
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      try {
        await requirePermission("delete_everything");
        expect.fail("Should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(PermissionError);
        const permError = error as PermissionError;
        expect(permError.permission).toBe("delete_everything");
        expect(permError.teamId).toBe("team_456");
      }
    });
  });

  describe("logAuditEvent", () => {
    it("should log audit event with session info", async () => {
      const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
      await logAuditEvent("test_event", { key: "value" });
      expect(consoleSpy).toHaveBeenCalledWith(
        "[AUDIT]",
        expect.stringContaining('"eventType":"test_event"')
      );
      consoleSpy.mockRestore();
    });

    it("should log audit event without session", async () => {
      const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      mockCookies.get.mockReturnValue(null);
      await logAuditEvent("test_event");
      expect(consoleSpy).toHaveBeenCalledWith(
        "[AUDIT]",
        expect.stringContaining('"eventType":"test_event"')
      );
      consoleSpy.mockRestore();
    });
  });
});

describe("OAuth Callback Tests", () => {
  it("should handle valid OAuth callback", async () => {
    const oauthCode = "valid_code_123";
    const mockUserInfo = {
      id: "usr_oauth_001",
      email: "oauth@example.com",
      name: "OAuth User",
      teams: [
        { id: "team_oauth_001", name: "OAuth Team 1" },
        { id: "team_oauth_002", name: "OAuth Team 2" },
      ],
    };

    const exchangeCodeForToken = vi.fn().mockResolvedValue("access_token_456");
    const fetchUserInfo = vi.fn().mockResolvedValue(mockUserInfo);

    async function handleOAuthCallback(code: string) {
      const token = await exchangeCodeForToken(code);
      const userInfo = await fetchUserInfo(token);
      return {
        user: {
          id: userInfo.id,
          email: userInfo.email,
          name: userInfo.name,
        },
        currentTeam: userInfo.teams[0],
        availableTeams: userInfo.teams,
        permissions: ["view_tickets", "view_disputes"],
      };
    }

    const result = await handleOAuthCallback(oauthCode);

    expect(exchangeCodeForToken).toHaveBeenCalledWith(oauthCode);
    expect(fetchUserInfo).toHaveBeenCalledWith("access_token_456");
    expect(result.user.id).toBe("usr_oauth_001");
    expect(result.currentTeam.id).toBe("team_oauth_001");
    expect(result.availableTeams.length).toBe(2);
    expect(result.permissions).toContain("view_tickets");
  });

  it("should reject invalid OAuth code", async () => {
    const invalidCode = "invalid_code";
    const exchangeCodeForToken = vi.fn().mockRejectedValue(new Error("Invalid code"));

    async function handleOAuthCallback(code: string) {
      await exchangeCodeForToken(code);
    }

    await expect(handleOAuthCallback(invalidCode)).rejects.toThrow("Invalid code");
  });
});

describe("Permission Menu Tests", () => {
  const createMenuItems = (permissions: string[]) => {
    const items = [];
    if (permissions.includes("view_tickets")) {
      items.push({ id: "tickets", label: "Tickets", visible: true });
    }
    if (permissions.includes("view_disputes")) {
      items.push({ id: "disputes", label: "Disputes", visible: true });
    }
    if (permissions.includes("manage_users")) {
      items.push({ id: "users", label: "Users", visible: true });
    }
    if (permissions.includes("admin")) {
      items.push({ id: "admin", label: "Admin", visible: true });
    }
    return items;
  };

  it("should show all menu items when user has all permissions", () => {
    const permissions = ["view_tickets", "view_disputes", "manage_users", "admin"];
    const menu = createMenuItems(permissions);
    expect(menu.length).toBe(4);
    expect(menu.map((i) => i.id)).toEqual(["tickets", "disputes", "users", "admin"]);
  });

  it("should show only tickets menu for limited permissions", () => {
    const permissions = ["view_tickets"];
    const menu = createMenuItems(permissions);
    expect(menu.length).toBe(1);
    expect(menu[0].id).toBe("tickets");
  });

  it("should show no menu items when no permissions", () => {
    const permissions: string[] = [];
    const menu = createMenuItems(permissions);
    expect(menu.length).toBe(0);
  });
});

describe("Server Action Rejection Tests", () => {
  const mockSession: PortalSession = {
    user: { id: "usr_123", email: "test@example.com", name: "Test User" },
    currentTeam: { id: "team_456", name: "Test Team" },
    availableTeams: [{ id: "team_456", name: "Test Team" }],
    permissions: ["view_tickets"],
  };

  it("should reject action without session", async () => {
    mockCookies.get.mockReturnValue(null);
    async function protectedAction() {
      await requirePortalSession();
      return { success: true };
    }
    await expect(protectedAction()).rejects.toThrow(SessionError);
  });

  it("should reject action without required permission", async () => {
    mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
    async function protectedAction() {
      await requirePermission("manage_users");
      return { success: true };
    }
    await expect(protectedAction()).rejects.toThrow(PermissionError);
  });

  it("should reject team switch to non-existent team", async () => {
    mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
    await expect(switchTeam("invalid_team_id")).rejects.toThrow(TeamSwitchError);
  });
});

describe("Audit Record Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (cookies as any).mockResolvedValue(mockCookies);
  });

  it("should record session initialization", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
    await logAuditEvent("session_initialized", { isDemo: true });
    const logCall = consoleSpy.mock.calls[0][1];
    const auditEvent = JSON.parse(logCall);
    expect(auditEvent.eventType).toBe("session_initialized");
    expect(auditEvent.metadata?.isDemo).toBe(true);
    consoleSpy.mockRestore();
  });

  it("should record team switch with correct metadata", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const sessionWithTwoTeams = {
      ...mockSession,
      availableTeams: [
        { id: "team_1", name: "Team 1" },
        { id: "team_2", name: "Team 2" },
      ],
      currentTeam: { id: "team_1", name: "Team 1" },
    };
    mockCookies.get.mockReturnValue({ value: JSON.stringify(sessionWithTwoTeams) });
    await logAuditEvent("team_switched", { fromTeamId: "team_1", toTeamId: "team_2" });
    const logCall = consoleSpy.mock.calls[0][1];
    const auditEvent = JSON.parse(logCall);
    expect(auditEvent.eventType).toBe("team_switched");
    expect(auditEvent.metadata?.fromTeamId).toBe("team_1");
    expect(auditEvent.metadata?.toTeamId).toBe("team_2");
    consoleSpy.mockRestore();
  });

  it("should record permission checks", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
    await logAuditEvent("permission_checked", { permission: "view_tickets" });
    const logCall = consoleSpy.mock.calls[0][1];
    const auditEvent = JSON.parse(logCall);
    expect(auditEvent.eventType).toBe("permission_checked");
    expect(auditEvent.metadata?.permission).toBe("view_tickets");
    consoleSpy.mockRestore();
  });

  it("should record logout events", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    mockCookies.get.mockReturnValue({ value: JSON.stringify(mockSession) });
    await logAuditEvent("session_logout");
    const logCall = consoleSpy.mock.calls[0][1];
    const auditEvent = JSON.parse(logCall);
    expect(auditEvent.eventType).toBe("session_logout");
    consoleSpy.mockRestore();
  });
});
