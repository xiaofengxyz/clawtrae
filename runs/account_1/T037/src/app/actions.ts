"use server";

import {
  requirePortalSession,
  switchTeam,
  setPortalSession,
  clearPortalSession,
  requirePermission,
  logAuditEvent,
  PortalSession,
  TeamSwitchError,
  PermissionError,
  SessionError,
} from "../lib/portal-session";

export async function initDemoSession() {
  const demoSession: PortalSession = {
    user: {
      id: "usr_123",
      email: "partner@example.com",
      name: "Alice Partner",
    },
    currentTeam: { id: "team_456", name: "Alpha Partners" },
    availableTeams: [
      { id: "team_456", name: "Alpha Partners" },
      { id: "team_789", name: "Beta Solutions" },
    ],
    permissions: ["view_tickets", "view_disputes", "manage_users"],
  };
  await setPortalSession(demoSession);
  await logAuditEvent("session_initialized", { isDemo: true });
  return demoSession;
}

export async function handleSwitchTeam(teamId: string) {
  try {
    return await switchTeam(teamId);
  } catch (error) {
    if (error instanceof TeamSwitchError) {
      return { error: error.message };
    }
    throw error;
  }
}

export async function handleLogout() {
  await logAuditEvent("session_logout");
  await clearPortalSession();
}

export async function getProtectedAction() {
  try {
    const session = await requirePortalSession();
    await requirePermission("view_tickets");
    await logAuditEvent("protected_action_executed");
    return { success: true, team: session.currentTeam };
  } catch (error) {
    if (error instanceof SessionError) {
      return { error: "Please sign in first" };
    }
    if (error instanceof PermissionError) {
      return { error: "Not authorized: " + error.message };
    }
    throw error;
  }
}
