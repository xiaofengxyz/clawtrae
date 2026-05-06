"use client";

import { useState, useEffect } from "react";
import { summarizePortalState } from "../lib/portal";
import {
  initDemoSession,
  handleSwitchTeam,
  handleLogout,
  getProtectedAction,
} from "./actions";
import { PortalSession } from "../lib/portal-session";

export default function Page() {
  const [session, setSession] = useState<PortalSession | null>(null);
  const [message, setMessage] = useState<string>("");

  async function onInitSession() {
    const s = await initDemoSession();
    setSession(s);
    setMessage("Demo session initialized!");
  }

  async function onSwitchTeam(teamId: string) {
    const result = await handleSwitchTeam(teamId);
    if ("error" in result) {
      setMessage(result.error);
    } else {
      setSession(result);
      setMessage("Switched team successfully");
    }
  }

  async function onLogout() {
    await handleLogout();
    setSession(null);
    setMessage("Logged out");
  }

  async function onProtectedAction() {
    const result = await getProtectedAction();
    if ("error" in result) {
      setMessage(result.error);
    } else {
      setMessage("Protected action completed for team: " + result.team.name);
    }
  }

  const summary = summarizePortalState({ tickets: 42, disputes: 3 });

  return (
    <main style={{ padding: "2rem" }}>
      <h1>MeridianOps Partner Portal</h1>
      <p>{summary.label}</p>

      {message && <p style={{ color: "#0070f3" }}>{message}</p>}

      {!session ? (
        <button onClick={onInitSession} style={{ padding: "0.5rem 1rem" }}>
          Initialize Demo Session
        </button>
      ) : (
        <div style={{ marginTop: "1.5rem" }}>
          <h2>Session Info</h2>
          <p>
            <strong>User:</strong> {session.user.name} ({session.user.email})
          </p>
          <p>
            <strong>Current Team:</strong> {session.currentTeam.name}
          </p>
          <p>
            <strong>Permissions:</strong> {session.permissions.join(", ")}
          </p>

          <div style={{ marginTop: "1rem" }}>
            <strong>Available Teams:</strong>
            {session.availableTeams.map((team) => (
              <button
                key={team.id}
                onClick={() => onSwitchTeam(team.id)}
                disabled={team.id === session.currentTeam.id}
                style={{ marginLeft: "0.5rem", padding: "0.25rem 0.5rem" }}
              >
                {team.name}
              </button>
            ))}
          </div>

          <div style={{ marginTop: "1rem" }}>
            <button
              onClick={onProtectedAction}
              style={{ marginRight: "0.5rem", padding: "0.5rem 1rem" }}
            >
              Run Protected Action
            </button>
            <button onClick={onLogout} style={{ padding: "0.5rem 1rem" }}>
              Logout
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
