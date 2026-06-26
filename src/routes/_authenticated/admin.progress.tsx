import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { RotateCcw, AlertTriangle } from "lucide-react";
import { differenceInCalendarDays, format } from "date-fns";
import { toast } from "sonner";
import { retrainUserModule } from "@/lib/training.functions";

export const Route = createFileRoute("/_authenticated/admin/progress")({
  component: ProgressPage,
});

type TrainingType = "standard" | "probation_m1" | "probation_m2" | "probation_m3" | "adhoc";

type QuizStat = { id: string; title: string; best: number; passed: boolean; attempts: number };
type ModuleRow = {
  id: string;
  name: string;
  total: number;
  completed: number;
  quizzes: QuizStat[];
  training_type: TrainingType;
  attempt_number: number;
  deadline: string | null;
  enrollment_id: string;
};
type Row = {
  user_id: string;
  email: string;
  full_name: string | null;
  modules: ModuleRow[];
};

const TYPE_LABEL: Record<TrainingType, string> = {
  standard: "Standard",
  probation_m1: "Probation M1",
  probation_m2: "Probation M2",
  probation_m3: "Probation M3",
  adhoc: "Ad-hoc",
};

function ProgressPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "standard" | "probation" | "retraining" | "adhoc">("all");
  const [retraining, setRetraining] = useState<{ userId: string; moduleId: string; userName: string; moduleName: string } | null>(null);
  const retrainFn = useServerFn(retrainUserModule);

  const load = async () => {
    setLoading(true);
    const [usersRes, modulesRes, videosRes, assignmentsRes, ugRes, progRes, quizzesRes, attemptsRes] = await Promise.all([
      supabase.from("profiles").select("id, email, full_name").order("email"),
      supabase.from("modules").select("id, name"),
      supabase.from("videos").select("id, module_id"),
      supabase.from("module_assignments").select("id, module_id, user_id, group_id, training_type, attempt_number, attempt_status, deadline").eq("attempt_status", "active"),
      supabase.from("user_groups").select("user_id, group_id"),
      supabase.from("video_progress").select("user_id, video_id").eq("completed", true),
      supabase.from("module_quizzes").select("id, module_id, title"),
      supabase.from("quiz_attempts").select("user_id, quiz_id, score, passed, attempt_number"),
    ]);

    const users = usersRes.data ?? [];
    const modules = modulesRes.data ?? [];
    const videos = videosRes.data ?? [];
    const assignments = assignmentsRes.data ?? [];
    const userGroups = ugRes.data ?? [];
    const progress = progRes.data ?? [];
    const allQuizzes = quizzesRes.data ?? [];
    const attempts = attemptsRes.data ?? [];

    const videosByModule = new Map<string, string[]>();
    for (const v of videos) {
      const arr = videosByModule.get(v.module_id) ?? [];
      arr.push(v.id);
      videosByModule.set(v.module_id, arr);
    }
    const quizzesByModule = new Map<string, { id: string; title: string }[]>();
    for (const q of allQuizzes) {
      const arr = quizzesByModule.get(q.module_id) ?? [];
      arr.push({ id: q.id, title: q.title });
      quizzesByModule.set(q.module_id, arr);
    }
    const groupsByUser = new Map<string, string[]>();
    for (const ug of userGroups) {
      const arr = groupsByUser.get(ug.user_id) ?? [];
      arr.push(ug.group_id);
      groupsByUser.set(ug.user_id, arr);
    }
    const completedByUser = new Map<string, Set<string>>();
    for (const p of progress) {
      const s = completedByUser.get(p.user_id) ?? new Set();
      s.add(p.video_id);
      completedByUser.set(p.user_id, s);
    }
    const quizStatByUser = new Map<string, Map<string, { best: number; passed: boolean; attempts: number }>>();
    for (const a of attempts) {
      const m = quizStatByUser.get(a.user_id) ?? new Map();
      const cur = m.get(a.quiz_id) ?? { best: 0, passed: false, attempts: 0 };
      cur.best = Math.max(cur.best, Number(a.score));
      cur.passed = cur.passed || a.passed;
      cur.attempts = Math.max(cur.attempts, a.attempt_number);
      m.set(a.quiz_id, cur);
      quizStatByUser.set(a.user_id, m);
    }

    const result: Row[] = users.map((u) => {
      const userGroupIds = groupsByUser.get(u.id) ?? [];
      const userAssigns = assignments.filter((a) => a.user_id === u.id || (a.group_id && userGroupIds.includes(a.group_id)));
      const seen = new Set<string>();
      const userMods: ModuleRow[] = [];
      for (const a of userAssigns) {
        if (seen.has(a.module_id)) continue;
        seen.add(a.module_id);
        const m = modules.find((mm) => mm.id === a.module_id);
        if (!m) continue;
        const vids = videosByModule.get(m.id) ?? [];
        const qs = quizzesByModule.get(m.id) ?? [];
        const done = vids.filter((vid) => completedByUser.get(u.id)?.has(vid)).length;
        const qStats = qs.map((q) => {
          const s = quizStatByUser.get(u.id)?.get(q.id);
          return { id: q.id, title: q.title, best: s?.best ?? 0, passed: s?.passed ?? false, attempts: s?.attempts ?? 0 };
        });
        const quizPassed = qStats.filter((q) => q.passed).length;
        userMods.push({
          id: m.id,
          name: m.name,
          total: vids.length + qs.length,
          completed: done + quizPassed,
          quizzes: qStats,
          training_type: (a.training_type ?? "standard") as TrainingType,
          attempt_number: a.attempt_number ?? 1,
          deadline: a.deadline ?? null,
          enrollment_id: a.id,
        });
      }
      return { user_id: u.id, email: u.email, full_name: u.full_name, modules: userMods };
    });
    setRows(result);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <p className="text-muted-foreground">Loading…</p>;

  const matches = (mr: ModuleRow) => {
    if (filter === "all") return true;
    if (filter === "standard") return mr.training_type === "standard";
    if (filter === "probation") return mr.training_type.startsWith("probation");
    if (filter === "retraining") return mr.attempt_number > 1;
    if (filter === "adhoc") return mr.training_type === "adhoc";
    return true;
  };

  const overdueCount = rows
    .flatMap((r) => r.modules)
    .filter(
      (m) =>
        m.training_type === "adhoc" &&
        m.deadline &&
        new Date(m.deadline) < new Date() &&
        m.completed < m.total,
    ).length;

  const typeBadge = (t: TrainingType) => {
    if (t === "standard") return null;
    const cls =
      t === "adhoc"
        ? "border-red-500/40 text-red-600 dark:text-red-400"
        : "border-amber-500/40 text-amber-600 dark:text-amber-400";
    return (
      <Badge variant="outline" className={cls}>
        {TYPE_LABEL[t]}
      </Badge>
    );
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Progress</h1>
        <p className="text-muted-foreground">Per-user completion across assigned modules</p>
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)} className="mb-4">
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="standard">Standard</TabsTrigger>
          <TabsTrigger value="probation">Probation</TabsTrigger>
          <TabsTrigger value="retraining">Retraining</TabsTrigger>
          <TabsTrigger value="adhoc">
            Ad-hoc
            {overdueCount > 0 && (
              <Badge variant="destructive" className="ml-2">
                {overdueCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {filter === "adhoc" && overdueCount > 0 && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-400">
          <AlertTriangle className="h-4 w-4" /> {overdueCount} ad-hoc assignment{overdueCount !== 1 ? "s" : ""} overdue
        </div>
      )}

      <div className="space-y-3">
        {rows.map((r) => {
          const visible = r.modules.filter(matches);
          if (visible.length === 0) return null;
          return (
            <Card key={r.user_id} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="font-medium">{r.full_name || r.email}</div>
                  <div className="text-sm text-muted-foreground">{r.email}</div>
                </div>
                <div className="text-sm text-muted-foreground">{visible.length} module(s)</div>
              </div>
              <div className="space-y-3">
                {visible.map((m) => {
                  const pct = m.total ? Math.round((m.completed / m.total) * 100) : 0;
                  const overdue =
                    m.training_type === "adhoc" &&
                    m.deadline &&
                    new Date(m.deadline) < new Date() &&
                    pct < 100;
                  const completed = pct === 100;
                  return (
                    <div
                      key={m.enrollment_id}
                      className={`rounded-md border p-3 ${overdue ? "border-red-500/40 bg-red-500/5" : ""}`}
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium">{m.name}</span>
                        {typeBadge(m.training_type)}
                        {m.attempt_number > 1 && (
                          <Badge variant="outline" className="border-blue-500/40 text-blue-600 dark:text-blue-400">
                            Attempt {m.attempt_number}
                          </Badge>
                        )}
                        {m.deadline && (
                          <span className={`ml-auto text-xs ${overdue ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
                            Due {format(new Date(m.deadline), "MMM d, yyyy")}
                            {(() => {
                              const d = differenceInCalendarDays(new Date(m.deadline!), new Date());
                              if (d < 0) return ` · ${Math.abs(d)}d overdue`;
                              if (d === 0) return " · today";
                              return ` · ${d}d left`;
                            })()}
                          </span>
                        )}
                      </div>
                      <Progress value={pct} />
                      <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{m.completed}/{m.total} ({pct}%)</span>
                        {completed && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setRetraining({
                                userId: r.user_id,
                                moduleId: m.id,
                                userName: r.full_name || r.email,
                                moduleName: m.name,
                              })
                            }
                          >
                            <RotateCcw className="mr-1 h-3 w-3" /> Retrain
                          </Button>
                        )}
                      </div>
                      {m.quizzes.length > 0 && (
                        <div className="ml-1 mt-2 space-y-0.5 text-xs text-muted-foreground">
                          {m.quizzes.map((q) => (
                            <div key={q.id} className="flex justify-between">
                              <span>Quiz: {q.title}</span>
                              <span>
                                {q.attempts === 0
                                  ? "Not attempted"
                                  : `${q.passed ? "Passed" : "Failed"} · best ${q.best}% · ${q.attempts} attempt${q.attempts !== 1 ? "s" : ""}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })}
        {rows.every((r) => r.modules.filter(matches).length === 0) && (
          <Card className="p-10 text-center text-muted-foreground">No matching assignments</Card>
        )}
      </div>

      <AlertDialog open={!!retraining} onOpenChange={(o) => !o && setRetraining(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Trigger retraining?</AlertDialogTitle>
            <AlertDialogDescription>
              This will create a new attempt for <strong>{retraining?.userName}</strong> on{" "}
              <strong>{retraining?.moduleName}</strong>. Their previous completion will be archived. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!retraining) return;
                try {
                  await retrainFn({ data: { user_id: retraining.userId, module_id: retraining.moduleId } });
                  toast.success("Retraining started");
                  setRetraining(null);
                  load();
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
