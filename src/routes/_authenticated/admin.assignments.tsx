import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Plus, X, ChevronDown, CalendarDays, Users as UsersIcon, Check } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { format } from "date-fns";
import { createAdhocAssignment } from "@/lib/training.functions";

export const Route = createFileRoute("/_authenticated/admin/assignments")({
  component: AssignmentsPage,
});

type Profile = { id: string; email: string; full_name: string | null };
type Group = { id: string; name: string };
type Module = { id: string; name: string };
type Assignment = {
  id: string;
  module_id: string;
  user_id: string | null;
  group_id: string | null;
  due_date: string | null;
  modules: Module | null;
};

function AssignmentsPage() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [groupMembers, setGroupMembers] = useState<Record<string, string[]>>({});

  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<"user" | "group">("user");
  const [targetId, setTargetId] = useState("");
  const [moduleIds, setModuleIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState("");
  const [trainingKind, setTrainingKind] = useState<"standard" | "adhoc">("standard");

  const adhocFn = useServerFn(createAdhocAssignment);

  const load = async () => {
    const [u, g, m, a, ug] = await Promise.all([
      supabase.from("profiles").select("id, email, full_name").order("email"),
      supabase.from("groups").select("id, name").order("name"),
      supabase.from("modules").select("id, name").order("name"),
      supabase.from("module_assignments").select("id, module_id, user_id, group_id, due_date, modules(id, name)").eq("attempt_status", "active"),
      supabase.from("user_groups").select("user_id, group_id"),
    ]);
    setUsers(u.data ?? []); setGroups(g.data ?? []); setModules(m.data ?? []);
    setAssignments((a.data as Assignment[] | null) ?? []);
    const gm: Record<string, string[]> = {};
    for (const x of ug.data ?? []) (gm[x.group_id] ??= []).push(x.user_id);
    setGroupMembers(gm);
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (moduleIds.length === 0 || !targetId) return toast.error("Select at least one module and target");
    if (trainingKind === "adhoc") {
      if (!dueDate) return toast.error("Deadline is required for ad-hoc assignments");
      try {
        for (const mid of moduleIds) {
          await adhocFn({
            data: {
              module_id: mid,
              user_ids: target === "user" ? [targetId] : [],
              group_ids: target === "group" ? [targetId] : [],
              deadline: dueDate,
            },
          });
        }
        toast.success(`Assigned ${moduleIds.length} ad-hoc module(s)`);
      } catch (e) {
        return toast.error((e as Error).message);
      }
    } else {
      const rows = moduleIds.map((mid) => ({
        module_id: mid,
        due_date: dueDate || null,
        user_id: target === "user" ? targetId : null,
        group_id: target === "group" ? targetId : null,
      }));
      const { error } = await supabase.from("module_assignments").insert(rows);
      if (error) return toast.error(error.message);
      toast.success(`Assigned ${moduleIds.length} module(s)`);
    }
    setOpen(false); setModuleIds([]); setTargetId(""); setDueDate(""); setTrainingKind("standard");
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("module_assignments").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  // Per-user view: collect direct + via group assignments
  const perUser = users.map((u) => {
    const direct = assignments.filter((a) => a.user_id === u.id);
    const viaGroup = assignments.filter((a) => a.group_id && (groupMembers[a.group_id] ?? []).includes(u.id));
    return { user: u, direct, viaGroup };
  });

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Assignments</h1>
          <p className="text-muted-foreground">Assign modules to users or groups with optional due dates</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button><Plus className="mr-1 h-4 w-4" /> New Assignment</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Assign Module</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Modules</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-between font-normal">
                      <span className="truncate">
                        {moduleIds.length === 0
                          ? "Select modules"
                          : `${moduleIds.length} module(s) selected`}
                      </span>
                      <ChevronDown className="h-4 w-4 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-2" align="start">
                    <div className="max-h-64 space-y-1 overflow-y-auto">
                      {modules.map((m) => {
                        const checked = moduleIds.includes(m.id);
                        return (
                          <label
                            key={m.id}
                            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                setModuleIds((prev) =>
                                  v ? [...prev, m.id] : prev.filter((x) => x !== m.id),
                                )
                              }
                            />
                            <span className="text-sm">{m.name}</span>
                            {checked && <Check className="ml-auto h-4 w-4 text-primary" />}
                          </label>
                        );
                      })}
                      {modules.length === 0 && (
                        <p className="px-2 py-1 text-sm text-muted-foreground">No modules</p>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label>Assign to</Label>
                <Select value={target} onValueChange={(v) => { setTarget(v as "user" | "group"); setTargetId(""); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">Individual user</SelectItem>
                    <SelectItem value="group">Group</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{target === "user" ? "User" : "Group"}</Label>
                <Select value={targetId} onValueChange={setTargetId}>
                  <SelectTrigger><SelectValue placeholder={`Select ${target}`} /></SelectTrigger>
                  <SelectContent>
                    {(target === "user" ? users : groups).map((x) => (
                      <SelectItem key={x.id} value={x.id}>{"email" in x ? x.email : x.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Training type</Label>
                <Select value={trainingKind} onValueChange={(v) => setTrainingKind(v as "standard" | "adhoc")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="adhoc">Ad-hoc (Process Change)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{trainingKind === "adhoc" ? "Deadline (required)" : "Due date (optional)"}</Label>
                <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
              {trainingKind === "adhoc" && dueDate && (
                <div className="rounded-md border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-700 dark:text-red-400">
                  Users will be notified immediately with a deadline of {format(new Date(dueDate), "MMM d, yyyy")}.
                </div>
              )}
            </div>
            <DialogFooter><Button onClick={create}>Assign</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Group-level assignments */}
      {groups.length > 0 && (
        <Card className="mb-6 p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><UsersIcon className="h-4 w-4" /> Group Assignments</h2>
          <div className="space-y-2">
            {groups.map((g) => {
              const ga = assignments.filter((a) => a.group_id === g.id);
              if (ga.length === 0) return null;
              return (
                <div key={g.id} className="rounded-md border p-3">
                  <div className="mb-2 text-sm font-medium">{g.name}</div>
                  <div className="flex flex-wrap gap-2">
                    {ga.map((a) => (
                      <Badge key={a.id} variant="secondary" className="gap-1 py-1">
                        {a.modules?.name}
                        {a.due_date && <span className="text-muted-foreground">· due {format(new Date(a.due_date), "MMM d")}</span>}
                        <button onClick={() => remove(a.id)} className="ml-1 hover:text-destructive"><X className="h-3 w-3" /></button>
                      </Badge>
                    ))}
                  </div>
                </div>
              );
            })}
            {assignments.filter((a) => a.group_id).length === 0 && (
              <p className="text-sm text-muted-foreground">No group assignments yet</p>
            )}
          </div>
        </Card>
      )}

      <h2 className="mb-3 font-semibold">Per-User View</h2>
      <div className="space-y-2">
        {perUser.map(({ user, direct, viaGroup }) => (
          <Collapsible key={user.id}>
            <Card className="p-0">
              <CollapsibleTrigger className="flex w-full items-center justify-between p-4 text-left">
                <div>
                  <div className="font-medium">{user.full_name || user.email}</div>
                  <div className="text-sm text-muted-foreground">
                    {direct.length + viaGroup.length} module(s) assigned
                  </div>
                </div>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </CollapsibleTrigger>
              <CollapsibleContent className="border-t px-4 pb-4">
                {direct.length === 0 && viaGroup.length === 0 ? (
                  <p className="py-2 text-sm text-muted-foreground">No assignments</p>
                ) : (
                  <div className="space-y-2 pt-3">
                    {direct.map((a) => (
                      <div key={a.id} className="flex items-center justify-between rounded-md border p-2">
                        <div className="flex items-center gap-3 text-sm">
                          <span className="font-medium">{a.modules?.name}</span>
                          {a.due_date && (
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <CalendarDays className="h-3 w-3" /> {format(new Date(a.due_date), "MMM d, yyyy")}
                            </span>
                          )}
                          <Badge variant="outline">Direct</Badge>
                        </div>
                        <Button size="sm" variant="ghost" onClick={() => remove(a.id)} className="text-destructive hover:text-destructive">
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                    {viaGroup.map((a) => (
                      <div key={a.id} className="flex items-center justify-between rounded-md border border-dashed p-2">
                        <div className="flex items-center gap-3 text-sm">
                          <span className="font-medium">{a.modules?.name}</span>
                          {a.due_date && (
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <CalendarDays className="h-3 w-3" /> {format(new Date(a.due_date), "MMM d, yyyy")}
                            </span>
                          )}
                          <Badge variant="secondary">via group</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CollapsibleContent>
            </Card>
          </Collapsible>
        ))}
        {perUser.length === 0 && <Card className="p-10 text-center text-muted-foreground">No users yet</Card>}
      </div>
    </div>
  );
}
