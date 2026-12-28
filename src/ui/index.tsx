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
  const propose = usePluginAction("submit-proposal");
  const checkProposal = usePluginAction("proposal-status");
  const [links, setLinks] = useState<Record<number,string>>({});
  const [rationale, setRationale] = useState("");
  const [revision, setRevision] = useState(1);
  const [proposal, setProposal] = useState<{id:number;ticketId:number;status:string} | null>(null);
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
                  setLinks(previous => ({...previous, [ticket.id]:link.issueId}));
                  setResult(link.created
                    ? "Paperclip issue created: " + link.issueId
                    : "Already linked to Paperclip issue: " + link.issueId);
                },
                () => setResult("Import failed or needs manual reconciliation. No automatic retry was started.")
              ).finally(() => setChecking(false));
            }}>Import to Paperclip</button>
          {links[ticket.id] && <span style={{display:"inline-flex",gap:6,flexWrap:"wrap",marginLeft:6}}>
            <small>Linked: {links[ticket.id]}</small>
            {(["close", "reopen"] as const).map(action => <button
              type="button" key={action}
              disabled={checking || rationale.trim().length < 3 || revision < 1}
              onClick={() => {
                setChecking(true); setResult(null);
                void propose({
                  companyId, ticketId:ticket.id, issueId:links[ticket.id],
                  action, rationale, revision
                }).then(out => {
                  const value = out as {id:number;ticketId:number;status:string};
                  setProposal(value);
                  setResult("Proposal #" + value.id + " submitted: " + value.status
                    + ". A human must review it in ServDesk.");
                }, () => {
                  setResult("Proposal rejected or unavailable. Check ServDesk proposal permissions and draft.");
                }).finally(() => setChecking(false));
              }}>Suggest {action}</button>)}
          </span>}
        </li>)}
      </ul>
      {tickets.hasMore && <p style={{fontSize: 12}}>Showing up to 10 tickets. More are available in ServDesk.</p>}
    </div>}
    {tickets && <section style={{display:"grid",gap:6}}>
      <label htmlFor="proposal-rationale">Reason for recommending a ticket status change</label>
      <textarea id="proposal-rationale" value={rationale} maxLength={2000}
        onChange={event => setRationale(event.target.value)} rows={3}
        placeholder="Explain what was verified, so the service desk reviewer can decide."/>
      <label htmlFor="proposal-revision">Draft version (increment for a new proposal)</label>
      <input id="proposal-revision" type="number" min={1} max={999999}
        value={revision} onChange={event => setRevision(Number(event.target.value))}/>
      <small>Identical ticket, recommendation, reason and draft version reuse the
        same proposal. ServDesk alone approves changes; this plugin never does.</small>
      {proposal && <div>
        <p>Proposal #{proposal.id}: {proposal.status}</p>
        <button type="button" disabled={checking} onClick={() => {
          setChecking(true);
          void checkProposal({companyId,proposalId:proposal.id}).then(
            out => {
              const value = out as {id:number;ticketId:number;status:string};
              if(value.id !== proposal.id || value.ticketId !== proposal.ticketId) {
                setResult("Proposal status did not match the original ticket.");
              } else {
                setProposal(value);
                setResult("Proposal #" + value.id + ": " + value.status);
              }
            },
            () => setResult("Unable to read proposal status. Check the connection.")
          ).finally(() => setChecking(false));
        }}>Refresh review status</button>
      </div>}
    </section>}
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
