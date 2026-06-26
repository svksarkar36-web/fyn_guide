import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2, Shield, ShieldOff, Users as UsersIcon, Search, KeyRound, Upload, Copy } from "lucide-react";

import { toast } from "sonner";
import {
  adminCreateUser,
  adminBulkCreateUsers,
  adminUpdateUser,
  adminDeleteUser,
  adminSetRole,
  adminSetUserGroups,
} from "@/lib/admin-users.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: UsersPage,
});

type Profile = { id: string; email: string; full_name: string | null; created_at: string };
type Group = { id: string; name: string };

const PAGE_SIZE = 10;

function UsersPage() {
  const { user: me, isAdmin } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [roles, setRoles] = useState<Record<string, string[]>>({});
  const [groups, setGroups] = useState<Group[]>([]);
  const [userGroups, setUserGroups] = useState<Record<string, string[]>>({});

  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [groupsFor, setGroupsFor] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState<Profile | null>(null);

  const createFn = useServerFn(adminCreateUser);
  const bulkCreateFn = useServerFn(adminBulkCreateUsers);
  const updateFn = useServerFn(adminUpdateUser);
  const deleteFn = useServerFn(adminDeleteUser);
  const roleFn = useServerFn(adminSetRole);
  const groupsFn = useServerFn(adminSetUserGroups);

  const load = useCallback(async () => {
    const [u, g] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("groups").select("id, name").order("name"),
    ]);
    setUsers(u.data ?? []);
    setGroups(g.data ?? []);
    const ids = (u.data ?? []).map((x) => x.id);
    if (ids.length) {
      const [r, ug] = await Promise.all([
        supabase.from("user_roles").select("user_id, role").in("user_id", ids),
        supabase.from("user_groups").select("user_id, group_id").in("user_id", ids),
      ]);
      const rmap: Record<string, string[]> = {};
      for (const x of r.data ?? []) (rmap[x.user_id] ??= []).push(x.role);
      setRoles(rmap);
      const gmap: Record<string, string[]> = {};
      for (const x of ug.data ?? []) (gmap[x.user_id] ??= []).push(x.group_id);
      setUserGroups(gmap);
    } else {
      setRoles({});
      setUserGroups({});
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleAdmin = async (u: Profile, isAdmin: boolean) => {
    try {
      await roleFn({ data: { user_id: u.id, make_admin: !isAdmin } });
      toast.success(isAdmin ? "Admin role removed" : "Promoted to admin");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const sendPasswordReset = async (u: Profile) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(u.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success(`Password reset email sent to ${u.email}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? id;

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.full_name ?? "").toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedUsers = filteredUsers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Users</h1>
          <p className="text-muted-foreground">
            {isAdmin ? "Manage everyone in Fyn Guide" : "Users in the groups you manage"}
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setBulkOpen(true)}>
              <Upload className="mr-1 h-4 w-4" /> Bulk Add
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1 h-4 w-4" /> New User
            </Button>
          </div>
        )}
      </div>

      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name or email…"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-9"
          />
        </div>
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {filteredUsers.length} user{filteredUsers.length !== 1 ? "s" : ""}
        </span>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Email</th>
              <th className="p-3">Role</th>
              <th className="p-3">Groups</th>
              <th className="p-3">Joined</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedUsers.map((u) => {
              const userIsAdmin = (roles[u.id] ?? []).includes("admin");
              const isSelf = me?.id === u.id;
              return (
                <tr key={u.id} className="border-b last:border-0">
                  <td className="p-3 font-medium">{u.full_name || "—"}</td>
                  <td className="p-3 text-muted-foreground">{u.email}</td>
                  <td className="p-3">
                    <Badge variant={userIsAdmin ? "default" : "secondary"}>
                      {userIsAdmin ? "admin" : (roles[u.id] ?? []).includes("manager") ? "manager" : "user"}
                    </Badge>
                  </td>
                  <td className="p-3">
                    {(userGroups[u.id] ?? []).map((gid) => (
                      <Badge key={gid} variant="outline" className="mr-1">
                        {groupName(gid)}
                      </Badge>
                    ))}
                    {(userGroups[u.id] ?? []).length === 0 && (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {new Date(u.created_at).toLocaleDateString()}
                  </td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Edit"
                          onClick={() => setEditing(u)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Groups"
                          onClick={() => setGroupsFor(u)}
                        >
                          <UsersIcon className="h-4 w-4" />
                        </Button>
                      )}
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          title={userIsAdmin ? "Remove admin" : "Make admin"}
                          disabled={isSelf && userIsAdmin}
                          onClick={() => toggleAdmin(u, userIsAdmin)}
                        >
                          {userIsAdmin ? (
                            <ShieldOff className="h-4 w-4" />
                          ) : (
                            <Shield className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Send password reset"
                          onClick={() => sendPasswordReset(u)}
                        >
                          <KeyRound className="h-4 w-4" />
                        </Button>
                      )}
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Delete"
                          className="text-destructive hover:text-destructive"
                          disabled={isSelf}
                          onClick={() => setDeleting(u)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filteredUsers.length === 0 && (
          <p className="p-10 text-center text-muted-foreground">
            {users.length === 0 ? "No users yet" : "No users match your search"}
          </p>
        )}
      </Card>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {safePage} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
          >
            Next
          </Button>
        </div>
      )}

      <CreateUserDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreate={async (vals) => {
          await createFn({ data: vals });
          toast.success("User created");
          setCreateOpen(false);
          load();
        }}
      />

      <BulkCreateDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        onSubmit={async (users) => {
          const { results } = await bulkCreateFn({ data: { users } });
          const ok = results.filter((r) => r.ok).length;
          const failed = results.length - ok;
          if (ok) toast.success(`${ok} user${ok !== 1 ? "s" : ""} created`);
          if (failed) toast.error(`${failed} failed`);
          load();
          return results;
        }}
      />


      <EditUserDialog
        user={editing}
        onClose={() => setEditing(null)}
        onSave={async (vals) => {
          await updateFn({ data: vals });
          toast.success("User updated");
          setEditing(null);
          load();
        }}
      />

      <GroupsDialog
        user={groupsFor}
        allGroups={groups}
        currentIds={groupsFor ? userGroups[groupsFor.id] ?? [] : []}
        onClose={() => setGroupsFor(null)}
        onSave={async (ids) => {
          if (!groupsFor) return;
          await groupsFn({ data: { user_id: groupsFor.id, group_ids: ids } });
          toast.success("Groups updated");
          setGroupsFor(null);
          load();
        }}
      />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete user?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes <strong>{deleting?.email}</strong> and all their progress.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!deleting) return;
                try {
                  await deleteFn({ data: { user_id: deleting.id } });
                  toast.success("User deleted");
                  setDeleting(null);
                  load();
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CreateUserDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreate: (v: { email: string; password: string; full_name: string; is_admin: boolean }) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setEmail("");
      setFullName("");
      setPassword("");
      setIsAdmin(false);
    }
  }, [open]);

  const submit = async () => {
    if (!email.toLowerCase().endsWith("@fynmobility.com")) {
      toast.error("Email must be @fynmobility.com");
      return;
    }
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (!fullName.trim()) {
      toast.error("Full name is required");
      return;
    }
    setBusy(true);
    try {
      await onCreate({ email, password, full_name: fullName.trim(), is_admin: isAdmin });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New User</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <Label>Email</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@fynmobility.com"
            />
          </div>
          <div>
            <Label>Temporary password</Label>
            <Input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={isAdmin} onCheckedChange={(v) => setIsAdmin(!!v)} />
            Make this user an admin
          </label>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Creating…" : "Create user"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({
  user,
  onClose,
  onSave,
}: {
  user: Profile | null;
  onClose: () => void;
  onSave: (v: { user_id: string; full_name?: string; email?: string; password?: string }) => Promise<void>;
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name ?? "");
      setEmail(user.email);
      setPassword("");
    }
  }, [user]);

  if (!user) return null;

  const submit = async () => {
    const payload: { user_id: string; full_name?: string; email?: string; password?: string } = {
      user_id: user.id,
    };
    if (fullName.trim() && fullName !== (user.full_name ?? "")) payload.full_name = fullName.trim();
    if (email && email.toLowerCase() !== user.email.toLowerCase()) {
      if (!email.toLowerCase().endsWith("@fynmobility.com")) {
        toast.error("Email must be @fynmobility.com");
        return;
      }
      payload.email = email;
    }
    if (password) {
      if (password.length < 8) {
        toast.error("Password must be at least 8 characters");
        return;
      }
      payload.password = password;
    }
    setBusy(true);
    try {
      await onSave(payload);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit user</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label>Reset password (optional)</Label>
            <Input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank to keep current"
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function GroupsDialog({
  user,
  allGroups,
  currentIds,
  onClose,
  onSave,
}: {
  user: Profile | null;
  allGroups: Group[];
  currentIds: string[];
  onClose: () => void;
  onSave: (ids: string[]) => Promise<void>;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) setSelected(new Set(currentIds));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!user) return null;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const submit = async () => {
    setBusy(true);
    try {
      await onSave([...selected]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Groups for {user.email}</DialogTitle>
        </DialogHeader>
        <div className="max-h-72 space-y-2 overflow-auto">
          {allGroups.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No groups exist yet. Create some in the Groups page.
            </p>
          )}
          {allGroups.map((g) => (
            <label key={g.id} className="flex items-center gap-2 rounded-md p-2 hover:bg-accent">
              <Checkbox
                checked={selected.has(g.id)}
                onCheckedChange={() => toggle(g.id)}
              />
              <span className="text-sm">{g.name}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type BulkUser = { email: string; full_name: string; password?: string; is_admin?: boolean };
type BulkResult = { email: string; ok: boolean; password?: string; error?: string };

function BulkCreateDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSubmit: (users: BulkUser[]) => Promise<BulkResult[]>;
}) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [allAdmin, setAllAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<BulkResult[] | null>(null);

  useEffect(() => {
    if (open) {
      setText("");
      setFileName(null);
      setAllAdmin(false);
      setResults(null);
    }
  }, [open]);

  const parsed = parseBulk(text, allAdmin);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      toast.error("Please upload a .csv file");
      return;
    }
    if (file.size > 1_000_000) {
      toast.error("File too large (max 1MB)");
      return;
    }
    const content = await file.text();
    setText(content);
    setFileName(file.name);
  };

  const downloadTemplate = () => {
    const csv = "email,full_name,password\njane@fynmobility.com,Jane Doe,\njohn@fynmobility.com,John Smith,Hunter2025\n";
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "users-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const submit = async () => {
    if (!parsed.users.length) {
      toast.error("Upload a CSV with at least one user");
      return;
    }
    if (parsed.errors.length) {
      toast.error(`Fix ${parsed.errors.length} invalid row${parsed.errors.length !== 1 ? "s" : ""} first`);
      return;
    }
    setBusy(true);
    try {
      const r = await onSubmit(parsed.users);
      setResults(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copyResults = () => {
    if (!results) return;
    const lines = ["email,password,status"];
    for (const r of results) {
      lines.push(`${r.email},${r.password ?? ""},${r.ok ? "ok" : `error: ${r.error ?? ""}`}`);
    }
    navigator.clipboard.writeText(lines.join("\n"));
    toast.success("Copied to clipboard");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Bulk add users</DialogTitle>
        </DialogHeader>

        {!results ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Upload a CSV with columns{" "}
                <code className="rounded bg-muted px-1 text-xs">email,full_name,password</code>.
                Password is optional. Max 200 rows.
              </p>
              <Button variant="link" size="sm" onClick={downloadTemplate} className="shrink-0 px-0">
                Download template
              </Button>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed border-input bg-muted/30 p-6 text-sm hover:bg-muted/50">
              <Upload className="h-6 w-6 text-muted-foreground" />
              <span className="font-medium">
                {fileName ? fileName : "Click to upload CSV"}
              </span>
              {fileName && (
                <span className="text-xs text-muted-foreground">
                  {parsed.users.length} valid row{parsed.users.length !== 1 ? "s" : ""}
                </span>
              )}
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => onFile(e.target.files?.[0])}
              />
            </label>

            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2">
                <Checkbox checked={allAdmin} onCheckedChange={(v) => setAllAdmin(!!v)} />
                Make all admins
              </label>
              <span className="text-muted-foreground">
                {parsed.users.length} valid
                {parsed.errors.length > 0 && (
                  <span className="ml-2 text-destructive">{parsed.errors.length} invalid</span>
                )}
              </span>
            </div>
            {parsed.errors.length > 0 && (
              <div className="max-h-32 overflow-auto rounded-md border border-destructive/50 bg-destructive/5 p-2 text-xs">
                {parsed.errors.map((e, i) => (
                  <div key={i} className="text-destructive">
                    Line {e.line}: {e.message}
                  </div>
                ))}
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={busy || !parsed.users.length}>
                {busy ? "Creating…" : `Create ${parsed.users.length} user${parsed.users.length !== 1 ? "s" : ""}`}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm">
                <span className="font-medium text-foreground">
                  {results.filter((r) => r.ok).length} created
                </span>
                {results.some((r) => !r.ok) && (
                  <span className="ml-2 text-destructive">
                    {results.filter((r) => !r.ok).length} failed
                  </span>
                )}
              </p>
              <Button variant="outline" size="sm" onClick={copyResults}>
                <Copy className="mr-1 h-4 w-4" /> Copy CSV
              </Button>
            </div>
            <div className="max-h-80 overflow-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="border-b bg-muted/50">
                  <tr>
                    <th className="p-2 text-left">Email</th>
                    <th className="p-2 text-left">Password</th>
                    <th className="p-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="p-2 font-mono">{r.email}</td>
                      <td className="p-2 font-mono">{r.password ?? "—"}</td>
                      <td className={`p-2 ${r.ok ? "text-foreground" : "text-destructive"}`}>
                        {r.ok ? "Created" : r.error}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Save these passwords now — they can't be retrieved later. Share them with each user along with the login URL.
            </p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function parseBulk(text: string, allAdmin: boolean): {
  users: BulkUser[];
  errors: { line: number; message: string }[];
} {
  const users: BulkUser[] = [];
  const errors: { line: number; message: string }[] = [];
  const lines = text.split(/\r?\n/);
  const seen = new Set<string>();
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    // Skip header row
    if (idx === 0 && /^email\b/i.test(line)) return;
    const parts = line.split(",").map((p) => p.trim());
    const [email, full_name, password] = parts;
    if (!email || !full_name) {
      errors.push({ line: idx + 1, message: "Need at least email and full name" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push({ line: idx + 1, message: `Invalid email: ${email}` });
      return;
    }
    if (!email.toLowerCase().endsWith("@fynmobility.com")) {
      errors.push({ line: idx + 1, message: "Email must be @fynmobility.com" });
      return;
    }
    if (password && password.length < 8) {
      errors.push({ line: idx + 1, message: "Password must be 8+ chars" });
      return;
    }
    const lower = email.toLowerCase();
    if (seen.has(lower)) {
      errors.push({ line: idx + 1, message: `Duplicate email in list: ${email}` });
      return;
    }
    seen.add(lower);
    users.push({
      email: lower,
      full_name,
      password: password || undefined,
      is_admin: allAdmin,
    });
  });
  return { users, errors };
}

