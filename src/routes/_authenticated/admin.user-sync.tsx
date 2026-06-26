import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, Check, Loader2, AlertCircle } from "lucide-react";
import {
  getSyncConfig,
  testSyncEndpoint,
  getRecentSyncedUsers,
} from "@/lib/user-sync.functions";

export const Route = createFileRoute("/_authenticated/admin/user-sync")({
  component: UserSyncPage,
});

function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">{label}</Label>
      <div className="flex gap-2">
        <Input readOnly value={value} className="font-mono text-xs" />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

function UserSyncPage() {
  const fetchConfig = useServerFn(getSyncConfig);
  const fetchUsers = useServerFn(getRecentSyncedUsers);
  const runTest = useServerFn(testSyncEndpoint);

  const endpointUrl = useMemo(
    () =>
      typeof window !== "undefined"
        ? `${window.location.origin}/api/public/sync-users-from-sheet`
        : "",
    [],
  );

  const configQ = useQuery({
    queryKey: ["sync-config"],
    queryFn: () => fetchConfig(),
  });

  const usersQ = useQuery({
    queryKey: ["sync-recent-users"],
    queryFn: () => fetchUsers(),
  });

  const testMut = useMutation({
    mutationFn: () => runTest({ data: { endpointUrl } }),
    onSuccess: () => usersQ.refetch(),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">User Sync</h1>
        <p className="text-muted-foreground">
          Auto-create platform users from a Google Sheet via a secret-protected endpoint.
        </p>
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="text-lg font-semibold">Endpoint</h2>
        {!configQ.data?.hasSecret && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 mt-0.5" />
            <div>SYNC_SECRET_KEY is not set on the server. Configure it before using this endpoint.</div>
          </div>
        )}
        <CopyField label="POST URL" value={endpointUrl} />
        <CopyField
          label="Header: x-sync-secret"
          value={configQ.data?.secret ?? "(loading…)"}
        />
        <div className="flex items-center gap-3 pt-2">
          <Button onClick={() => testMut.mutate()} disabled={testMut.isPending}>
            {testMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Test Connection
          </Button>
          {testMut.data && (
            <span className="text-sm text-muted-foreground">
              HTTP {testMut.data.status} — test user {testMut.data.testEmail} (auto-deleted)
            </span>
          )}
          {testMut.error && (
            <span className="text-sm text-destructive">{(testMut.error as Error).message}</span>
          )}
        </div>
        {testMut.data && (
          <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
            {testMut.data.bodyText}
          </pre>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-lg font-semibold">Setup: Google Sheets</h2>
        <ol className="list-decimal pl-5 text-sm space-y-1.5 text-muted-foreground">
          <li>Create a sheet with columns: <code>email</code>, <code>full_name</code>, <code>role</code>, <code>user_id</code>, <code>status</code>.</li>
          <li>Open <strong>Extensions → Apps Script</strong>.</li>
          <li>Paste the Apps Script code (provided in chat) and replace <code>ENDPOINT_URL</code> and <code>SECRET</code> with the values above.</li>
          <li>Run <code>setup()</code> once to authorize and install the onEdit trigger.</li>
          <li>Add a new row in the sheet — the <code>user_id</code> column will populate automatically.</li>
        </ol>
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 text-lg font-semibold">Recently created users</h2>
        {usersQ.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !usersQ.data?.users.length ? (
          <p className="text-sm text-muted-foreground">No users yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Roles</th>
                  <th className="py-2">Created</th>
                </tr>
              </thead>
              <tbody>
                {usersQ.data.users.map((u) => (
                  <tr key={u.id} className="border-t">
                    <td className="py-2 pr-3">{u.email}</td>
                    <td className="py-2 pr-3">{u.full_name ?? "—"}</td>
                    <td className="py-2 pr-3">{u.roles.join(", ") || "user"}</td>
                    <td className="py-2 text-muted-foreground">
                      {new Date(u.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
