import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { ShieldAlert, Plus, Lock, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { format, differenceInCalendarDays } from "date-fns";
import { toast } from "sonner";
import { startProbation, endProbation } from "@/lib/training.functions";

export const Route = createFileRoute("/_authenticated/admin/probation")({
  component: ProbationPage,
});

type Profile = { id: string; email: string; full_name: string | null };
type Module = { id: string; name: string; training_type: string };
type Track = {
  id: string;
  user_id: string;
  probation_start_date: string;
  current_month: number;
  month1_module_id: string;
  month2_module_id: string;
  month3_module_id: string;
  month1_completed_at: string | null;
  month2_completed_at: string | null;
  month3_completed_at: string | null;
};
type Assignment = {
  id: string;
  user_id: string | null;
  module_id: string;
  unlock_date: string | null;
  probation_month: number | null;
  attempt_status: string;
};

function ProbationPage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [userGroups, setUserGroups] = useState<Record<string, string>>({});
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [open, setOpen] = useState(false);

  const startFn = useServerFn(startProbation);
  const endFn = useServerFn(endProbation);

  const load = async () => {
    const [t, u, m, a, ug, g] = await Promise.all([
      supabase.from("probation_tracks").select("*"),
      supabase.from("profiles").select("id, email, full_name").order("email"),
      supabase.from("modules").select("id, name, training_type"),
      supabase
        .from("module_assignments")
        .select("id, user_id, module_id, unlock_date, probation_month, attempt_status")
        .eq("attempt_status", "active")
        .in("training_type", ["probation_m1", "probation_m2", "probation_m3"]),
      supabase.from("user_groups").select("user_id, group_id"),
      supabase.from("groups").select("id, name"),
    ]);
    setTracks((t.data ?? []) as Track[]);
    setUsers(u.data ?? []);
    setModules((m.data ?? []) as Module[]);
    setAssignments((a.data ?? []) as Assignment[]);
    setGroups(g.data ?? []);
    const ugMap: Record<string, string> = {};
    for (const r of ug.data ?? []) ugMap[r.user_id] = r.group_id;
    setUserGroups(ugMap);
  };
  useEffect(() => {
    load();
  }, []);

  const moduleName = (id: string) => modules.find((m) => m.id === id)?.name ?? "—";
  const userByid = (id: string) => users.find((u) => u.id === id);
  const groupName = (uid: string) => {
    const gid = userGroups[uid];
    return gid ? groups.find((g) => g.id === gid)?.name ?? "—" : "—";
  };

  const monthStatus = (track: Track, month: 1 | 2 | 3) => {
    const completedKey = `month${month}_completed_at` as const;
    if (track[completedKey]) return "complete" as const;
    const moduleId =
      month === 1
        ? track.month1_module_id
        : month === 2
          ? track.month2_module_id
          : track.month3_module_id;
    const a = assignments.find(
      (x) => x.user_id === track.user_id && x.module_id === moduleId,
    );
    if (!a) return "locked" as const;
    if (a.unlock_date && new Date(a.unlock_date) > new Date()) return "locked" as const;
    // unlocked & incomplete: overdue if next month's unlock has also passed
    const nextUnlockOffset = month * 31;
    const nextUnlock = new Date(track.probation_start_date);
    nextUnlock.setDate(nextUnlock.getDate() + nextUnlockOffset);
    if (new Date() > nextUnlock) return "overdue" as const;
    return "in_progress" as const;
  };

  const daysRemaining = (track: Track) => {
    const m = track.current_month;
    const offset = m * 31;
    const deadline = new Date(track.probation_start_date);
    deadline.setDate(deadline.getDate() + offset);
    return differenceInCalendarDays(deadline, new Date());
  };

  const statusBadge = (s: "locked" | "in_progress" | "complete" | "overdue") => {
    if (s === "complete")
      return (
        <Badge className="bg-green-500/15 text-green-700 hover:bg-green-500/15 dark:text-green-400">
          <CheckCircle2 className="mr-1 h-3 w-3" /> Complete
        </Badge>
      );
    if (s === "locked")
      return (
        <Badge variant="secondary">
          <Lock className="mr-1 h-3 w-3" /> Locked
        </Badge>
      );
    if (s === "overdue")
      return (
        <Badge variant="destructive">
          <AlertTriangle className="mr-1 h-3 w-3" /> Overdue
        </Badge>
      );
    return (
      <Badge className="bg-amber-500/15 text-amber-700 hover:bg-amber-500/15 dark:text-amber-400">
        <Clock className="mr-1 h-3 w-3" /> In Progress
      </Badge>
    );
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <ShieldAlert className="h-6 w-6 text-amber-500" /> Probation Training
          </h1>
          <p className="text-muted-foreground">3-month structured training for new joiners</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus className="mr-1 h-4 w-4" /> Start Probation
        </Button>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left">
            <tr>
              <th className="p-3">Learner</th>
              <th className="p-3">Group</th>
              <th className="p-3">Start date</th>
              <th className="p-3">Current month</th>
              <th className="p-3">Month 1</th>
              <th className="p-3">Month 2</th>
              <th className="p-3">Month 3</th>
              <th className="p-3">Days remaining</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {tracks.map((t) => {
              const u = userByid(t.user_id);
              const m1 = monthStatus(t, 1);
              const m2 = monthStatus(t, 2);
              const m3 = monthStatus(t, 3);
              const days = daysRemaining(t);
              return (
                <tr key={t.id} className="border-b last:border-0">
                  <td className="p-3">
                    <div className="font-medium">{u?.full_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{u?.email}</div>
                  </td>
                  <td className="p-3 text-muted-foreground">{groupName(t.user_id)}</td>
                  <td className="p-3 text-muted-foreground">
                    {format(new Date(t.probation_start_date), "MMM d, yyyy")}
                  </td>
                  <td className="p-3">
                    <Badge variant="outline">Month {t.current_month}</Badge>
                  </td>
                  <td className="p-3">
                    {statusBadge(m1)}
                    <div className="mt-1 text-xs text-muted-foreground">
                      {moduleName(t.month1_module_id)}
                    </div>
                  </td>
                  <td className="p-3">
                    {statusBadge(m2)}
                    <div className="mt-1 text-xs text-muted-foreground">
                      {moduleName(t.month2_module_id)}
                    </div>
                  </td>
                  <td className="p-3">
                    {statusBadge(m3)}
                    <div className="mt-1 text-xs text-muted-foreground">
                      {moduleName(t.month3_module_id)}
                    </div>
                  </td>
                  <td className="p-3">
                    <span className={days < 0 ? "text-destructive" : "text-muted-foreground"}>
                      {days < 0 ? `${Math.abs(days)} overdue` : `${days} days`}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        if (!confirm(`End probation for ${u?.email}?`)) return;
                        try {
                          await endFn({ data: { user_id: t.user_id } });
                          toast.success("Probation ended");
                          load();
                        } catch (e) {
                          toast.error((e as Error).message);
                        }
                      }}
                    >
                      End
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {tracks.length === 0 && (
          <p className="p-10 text-center text-muted-foreground">No active probation tracks</p>
        )}
      </Card>

      <StartProbationDialog
        open={open}
        onOpenChange={setOpen}
        users={users}
        modules={modules}
        onConfirm={async (vals) => {
          try {
            await startFn({ data: vals });
            toast.success("Probation started");
            setOpen(false);
            load();
          } catch (e) {
            console.error("startProbation failed", e);
            toast.error((e as Error).message);
          }
        }}
      />
    </div>
  );
}

function StartProbationDialog({
  open,
  onOpenChange,
  users,
  modules,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  users: Profile[];
  modules: Module[];
  onConfirm: (v: {
    user_id: string;
    month1_module_id: string;
    month2_module_id: string;
    month3_module_id: string;
  }) => Promise<void>;
}) {
  const [userId, setUserId] = useState("");
  const [m1, setM1] = useState("");
  const [m2, setM2] = useState("");
  const [m3, setM3] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setUserId("");
      setM1("");
      setM2("");
      setM3("");
      setSubmitting(false);
    }
  }, [open]);

  const buildOpts = (month: 1 | 2 | 3) => {
    const tag = `probation_m${month}`;
    const rank = (m: Module) => {
      if (m.training_type === tag) return 0;
      if (!m.training_type || m.training_type === "standard") return 1;
      if (m.training_type.startsWith("probation_m")) return 2;
      return 3;
    };
    return [...modules].sort((a, b) => {
      const r = rank(a) - rank(b);
      return r !== 0 ? r : a.name.localeCompare(b.name);
    });
  };
  const m1Opts = buildOpts(1);
  const m2Opts = buildOpts(2);
  const m3Opts = buildOpts(3);

  const renderItem = (m: Module, month: 1 | 2 | 3) => {
    const tag = `probation_m${month}`;
    let suffix = "";
    if (m.training_type === tag) suffix = "  ·  Recommended";
    else if (m.training_type?.startsWith("probation_m"))
      suffix = `  ·  Tagged: Month ${m.training_type.slice(-1)}`;
    const label = `${m.name}${suffix}`;
    return <SelectItem key={m.id} value={m.id} textValue={label}>{label}</SelectItem>;
  };

  const submit = async () => {
    if (submitting) return;
    if (!userId || !m1 || !m2 || !m3) {
      toast.error("All fields are required");
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm({
        user_id: userId,
        month1_module_id: m1,
        month2_module_id: m2,
        month3_module_id: m3,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start Probation Training</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Learner</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger>
                <SelectValue placeholder="Select user" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.full_name || u.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Month 1 module</Label>
            <Select value={m1} onValueChange={setM1}>
              <SelectTrigger>
                <SelectValue placeholder="Select module" />
              </SelectTrigger>
              <SelectContent>{m1Opts.map((m) => renderItem(m, 1))}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Month 2 module</Label>
            <Select value={m2} onValueChange={setM2}>
              <SelectTrigger>
                <SelectValue placeholder="Select module" />
              </SelectTrigger>
              <SelectContent>{m2Opts.map((m) => renderItem(m, 2))}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Month 3 module</Label>
            <Select value={m3} onValueChange={setM3}>
              <SelectTrigger>
                <SelectValue placeholder="Select module" />
              </SelectTrigger>
              <SelectContent>{m3Opts.map((m) => renderItem(m, 3))}</SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">
            Month 2 unlocks 31 days after start, Month 3 after 62 days.
          </p>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={submitting}>
            {submitting ? "Starting..." : "Start Probation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
