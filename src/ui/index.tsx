import { useState } from "react";
import {
  usePluginAction, usePluginData,
  type PluginWidgetProps, type PluginSettingsPageProps
} from "@paperclipai/plugin-sdk/ui";

type ConnectionState = {
  configured: boolean;
  baseUrlConfigured: boolean;
  secretConfigured: boolean;
  note: string;
};

function ConnectionPanel({ companyId }: { companyId: string }) {
  const {data, loading, error} = usePluginData<ConnectionState>(
    "connection-status", {companyId}
  );
  const run = usePluginAction("test-connection");
  const preview = usePluginAction("preview-tickets");
  const importOne = usePluginAction("import-ticket");
  const [tickets, setTickets] = useState<{tickets: Array<{id:number;summary:string;status:string}>;hasMore:boolean} | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  return <section aria-label="ServDesk integration status" style={{display: "grid", gap: 8}}>
    <strong>ServDesk Connector</strong>
    <p>Connect Paperclip with the ServDesk ticket API. Ticket changes still require human approval.</p>
    {loading && <p>Checking configuration…</p>}
    {error && <p role="alert">Unable to read connector configuration.</p>}
    {!loading && data && <p>
      URL: {data.baseUrlConfigured ? "configured" : "missing"} · Credential:
      {" "}{data.secretConfigured ? "protected reference configured" : "missing"}
    </p>}
    <button type="button" disabled={checking || !data?.configured}
      onClick={() => {
        setChecking(true); setResult(null);
        void run({companyId}).then(
          () => setResult("Connection verified. Authenticated ticket reads are available."),
          () => setResult("Connection failed. Check ServDesk URL, credential and network access.")
        ).finally(() => setChecking(false));
      }}>
      {checking ? "Testing…" : "Test connection"}
    </button>
    {result && <p role="status">{result}</p>}
    <button type="button" disabled={checking || !data?.configured}
      onClick={() => {
        setChecking(true); setTickets(null); setResult(null);
        void preview({companyId}).then(
          (response) => {
            const value = response as {tickets: Array<{id:number;summary:string;status:string}>;hasMore:boolean};
            setTickets(value);
            setResult(value.tickets.length ? "Loaded a read-only ticket preview." : "Connection works; there are no tickets to preview.");
          },
          () => setResult("Ticket preview failed. Verify the account has permission to read tickets.")
        ).finally(() => setChecking(false));
      }}>
      Preview recent tickets
    </button>
    {tickets && <div>
      <h4>Recent ServDesk tickets</h4>
      <ul style={{display: "grid", gap: 6, paddingLeft: 20}}>
        {tickets.tickets.map(ticket => <li key={ticket.id}>
          <strong>#{ticket.id}</strong> — {ticket.summary} <small>({ticket.status})</small>
          {" "}<button type="button" disabled={checking}
            aria-label={"Import ServDesk ticket " + ticket.id + " into Paperclip"}
            onClick={() => {
              setChecking(true); setResult(null);
              void importOne({companyId, ticketId: ticket.id}).then(
                (out) => {
                  const link = out as {created:boolean;issueId:string};
                  setResult(link.created
                    ? "Paperclip issue created: " + link.issueId
                    : "Already linked to Paperclip issue: " + link.issueId);
                },
                () => setResult("Import failed or needs manual reconciliation. No automatic retry was started.")
              ).finally(() => setChecking(false));
            }}>Import to Paperclip</button>
        </li>)}
      </ul>
      {tickets.hasMore && <p style={{fontSize: 12}}>Showing up to 10 tickets. More are available in ServDesk.</p>}
    </div>}
    <p style={{fontSize: 12}}>Import requires an explicit click. Existing links are reused by company and ServDesk instance. Never import the same ticket concurrently from multiple workers.</p>
    <p style={{fontSize: 12}}>Configure the instance URL and select a protected secret reference
      in Paperclip plugin settings. No ticket mutations are performed by this test.</p>
  </section>;
}

export function DashboardWidget({context}: PluginWidgetProps) {
  return <ConnectionPanel companyId={context.companyId ?? ""}/>;
}

export function SettingsPage({context}: PluginSettingsPageProps) {
  return <ConnectionPanel companyId={context.companyId ?? ""}/>;
}
