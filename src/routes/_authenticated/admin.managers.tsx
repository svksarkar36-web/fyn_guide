import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Layers, Plus, ShieldOff, UserCog } from "lucide-react";
import { toast } from "sonner";
import {
  adminSetManagerRole,
  adminSetManagerGroups,
} from "@/lib/admin-managers.functions";

export const Route = createFileRoute("/_authenticated/admin/managers")({
  component: ManagersPage,
});

type Profile = { id: string; email: string; full_name: string | null };
type Group = { id: string; name: string };

function ManagersPage() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [managerIds, setManagerIds] = useState<string[]>([]);
  const [managerGroups, setManagerGroups] = useState<Record<string, string[]>>({});

  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteId, setPromoteId] = useState("");
  const [editingManager, setEditingManager] = useState<Profile | null>(null);
  const [editingGroupIds, setEditingGroupIds] = useState<string[]>([]);

  const setRole = useServerFn(adminSetManagerRole);
  const setGroups2 = useServerFn(adminSetManagerGroups);

  const load = useCallback(async () => {
    const [u, g, r, mg] = await Promise.all([
      supabase.from("profiles").select("id, email, full_name").order("email"),
      supabase.from("groups").select("id, name").order("name"),
      supabase.from("user_roles").select("user_id, role").eq("role", "manager"),
      supabase.from("manager_groups").select("user_id, group_id"),
    ]);
    setUsers(u.data ?? []);
    setGroups(g.data ?? []);
    setManagerIds((r.data ?? []).map((x) => x.user_id));
    const map: Record<string, string[]> = {};
    for (const x of mg.data ?? []) (map[x.user_id] ??= []).push(x.group_id);
    setManagerGroups(map);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? id;
  const managers = users.filter((u) => managerIds.includes(u.id));
  const nonManagers = users.filter((u) => !managerIds.includes(u.id));

  const promote = async () => {
    if (!promoteId) return;
    try {
      await setRole({ data: { user_id: promoteId, make_manager: true } });
      toast.success("Promoted to manager");
      setPromoteOpen(false);
      setPromoteId("");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const demote = async (u: Profile) => {
    if (!confirm(`Remove manager role from ${u.email}? Their group bindings will be cleared.`)) return;
    try {
      await setRole({ data: { user_id: u.id, make_manager: false } });
      toast.success("Manager role removed");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const openEdit = (u: Profile) => {
    setEditingManager(u);
    setEditingGroupIds(managerGroups[u.id] ?? []);
  };

  const saveGroups = async () => {
    if (!editingManager) return;
    try {
      await setGroups2({ data: { user_id: editingManager.id, group_ids: editingGroupIds } });
      toast.success("Groups updated");
      setEditingManager(null);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Group Managers</h1>
          <p className="text-muted-foreground">
            Promote users to manage specific groups, their modules, and their progress
          </p>
        </div>
        <Button onClick={() => setPromoteOpen(true)}>
          <Plus className="mr-1 h-4 w-4" /> Add Manager
        </Button>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Email</th>
              <th className="p-3">Groups managed</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {managers.map((m) => (
              <tr key={m.id} className="border-b last:border-0">
                <td className="p-3 font-medium">{m.full_name || "—"}</td>
                <td className="p-3 text-muted-foreground">{m.email}</td>
                <td className="p-3">
                  {(managerGroups[m.id] ?? []).map((gid) => (
                    <Badge key={gid} variant="outline" className="mr-1">
                      {groupName(gid)}
                    </Badge>
                  ))}
                  {(managerGroups[m.id] ?? []).length === 0 && (
                    <span className="text-xs text-muted-foreground">No groups</span>
                  )}
                </td>
                <td className="p-3">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" title="Manage groups" onClick={() => openEdit(m)}>
                      <Layers className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Remove manager role"
                      className="text-destructive hover:text-destructive"
                      onClick={() => demote(m)}
                    >
                      <ShieldOff className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {managers.length === 0 && (
          <p className="p-10 text-center text-muted-foreground">No managers yet</p>
        )}
      </Card>

      <Dialog open={promoteOpen} onOpenChange={setPromoteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Manager</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Select user to promote</Label>
              <Select value={promoteId} onValueChange={setPromoteId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a user" />
                </SelectTrigger>
                <SelectContent>
                  {nonManagers.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.full_name ? `${u.full_name} — ${u.email}` : u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-2 text-xs text-muted-foreground">
                After promoting, assign one or more groups for them to manage.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={promote} disabled={!promoteId}>
              <UserCog className="mr-1 h-4 w-4" /> Promote
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingManager} onOpenChange={(o) => !o && setEditingManager(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Groups for {editingManager?.full_name || editingManager?.email}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {groups.length === 0 && (
              <p className="text-sm text-muted-foreground">No groups exist yet.</p>
            )}
            {groups.map((g) => {
              const checked = editingGroupIds.includes(g.id);
              return (
                <label
                  key={g.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(v) =>
                      setEditingGroupIds((prev) =>
                        v ? [...prev, g.id] : prev.filter((x) => x !== g.id),
                      )
                    }
                  />
                  <span className="text-sm">{g.name}</span>
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <Button onClick={saveGroups}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
