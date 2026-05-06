import { summarizePortalState } from "../lib/portal";

export default function Page() {
  const summary = summarizePortalState({ tickets: 0, disputes: 0 });
  return (
    <main>
      <h1>MeridianOps Partner Portal</h1>
      <p>{summary.label}</p>
    </main>
  );
}
