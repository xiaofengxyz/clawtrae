import { cookies } from "next/headers";

export type User = {
  id: string;
  email: string;
  name: string;
};

export type Team = {
  id: string;
  name: string;
};

export type PortalSession = {
  user: User;
  currentTeam: Team;
  availableTeams: Team[];
  permissions: string[];
};

export const SESSION_COOKIE_NAME = "partner_portal_session";

export async function getPortalSession(): Promise<PortalSession | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  
  if (!sessionCookie) {
    return null;
  }
  
  try {
    let session = JSON.parse(sessionCookie.value) as PortalSession;
    if (!validateSession(session)) {
      return null;
    }
    
    const validTeam = session.availableTeams.find(
      (t) => t.id === session.currentTeam.id
    );
    
    if (!validTeam && session.availableTeams.length > 0) {
      session = { ...session, currentTeam: session.availableTeams[0] };
      await setPortalSession(session);
    }
    
    return session;
  } catch {
    return null;
  }
}

export async function requirePortalSession(): Promise<PortalSession> {
  const session = await getPortalSession();
  if (!session) {
    throw new SessionError("Session not found");
  }
  return session;
}

function validateSession(session: unknown): session is PortalSession {
  if (!session || typeof session !== "object") return false;
  const s = session as Record<string, unknown>;
  return (
    typeof s.user === "object" &&
    typeof s.currentTeam === "object" &&
    Array.isArray(s.availableTeams) &&
    Array.isArray(s.permissions)
  );
}

export async function setPortalSession(session: PortalSession) {
  const cookieStore = await cookies();
  
  let validatedSession = { ...session };
  
  const validTeam = validatedSession.availableTeams.find(
    (t) => t.id === validatedSession.currentTeam.id
  );
  
  if (!validTeam && validatedSession.availableTeams.length > 0) {
    validatedSession.currentTeam = validatedSession.availableTeams[0];
  }
  
  cookieStore.set({
    name: SESSION_COOKIE_NAME,
    value: JSON.stringify(validatedSession),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearPortalSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export class SessionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionError";
  }
}

export async function switchTeam(teamId: string): Promise<PortalSession> {
  const session = await requirePortalSession();
  const targetTeam = session.availableTeams.find((t) => t.id === teamId);
  
  if (!targetTeam) {
    throw new TeamSwitchError(`Team ${teamId} not available`);
  }
  
  const newSession: PortalSession = {
    ...session,
    currentTeam: targetTeam,
  };
  
  await setPortalSession(newSession);
  await logAuditEvent("team_switched", { fromTeamId: session.currentTeam.id, toTeamId: teamId });
  
  return newSession;
}

export class TeamSwitchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TeamSwitchError";
  }
}

export async function hasPermission(permission: string): Promise<boolean> {
  const session = await getPortalSession();
  if (!session) return false;
  return session.permissions.includes(permission);
}

export async function requirePermission(permission: string): Promise<void> {
  const hasPerm = await hasPermission(permission);
  if (!hasPerm) {
    const session = await getPortalSession();
    throw new PermissionError(
      `Permission ${permission} required`,
      permission,
      session?.currentTeam.id
    );
  }
  await logAuditEvent("permission_checked", { permission });
}

export class PermissionError extends Error {
  permission: string;
  teamId?: string;
  
  constructor(message: string, permission: string, teamId?: string) {
    super(message);
    this.name = "PermissionError";
    this.permission = permission;
    this.teamId = teamId;
  }
}

export type AuditEvent = {
  timestamp: Date;
  eventType: string;
  userId?: string;
  teamId?: string;
  metadata?: Record<string, unknown>;
};

export async function logAuditEvent(
  eventType: string,
  metadata?: Record<string, unknown>
) {
  const session = await getPortalSession();
  const event: AuditEvent = {
    timestamp: new Date(),
    eventType,
    userId: session?.user.id,
    teamId: session?.currentTeam.id,
    metadata,
  };
  
  console.log("[AUDIT]", JSON.stringify(event));
}
