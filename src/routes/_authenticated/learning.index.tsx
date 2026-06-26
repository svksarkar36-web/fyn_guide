import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useT } from "@/lib/i18n";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, PlayCircle, Lock, AlertTriangle, RotateCcw, ShieldAlert } from "lucide-react";
import { format, differenceInCalendarDays } from "date-fns";

export const Route = createFileRoute("/_authenticated/learning/")({
  component: LearningPage,
});

type TrainingType = "standard" | "probation_m1" | "probation_m2" | "probation_m3" | "adhoc";

type ModuleWithProgress = {
  id: string;
  name: string;
  description: string | null;
  due_date: string | null;
  deadline: string | null;
  unlock_date: string | null;
  training_type: TrainingType;
  attempt_number: number;
  probation_month: number | null;
  total: number;
  completed: number;
};

function LearningPage() {
  const { user } = useAuth();
  const { t } = useT();
  const [modules, setModules] = useState<ModuleWithProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: assignments } = await supabase
        .from("module_assignments")
        .select(
          "module_id, due_date, deadline, unlock_date, training_type, attempt_number, probation_month, modules(id, name, description, videos(id))",
        )
        .eq("attempt_status", "active");

      const map = new Map<string, ModuleWithProgress>();
      for (const a of assignments ?? []) {
        const m = a.modules as
          | { id: string; name: string; description: string | null; videos: { id: string }[] }
          | null;
        if (!m) continue;
        const tt = (a.training_type ?? "standard") as TrainingType;
        // Prefer the more "active" entry per module (ad-hoc > probation > standard)
        const priority = (x: TrainingType) =>
          x === "adhoc" ? 3 : x.startsWith("probation") ? 2 : 1;
        const existing = map.get(m.id);
        const candidate: ModuleWithProgress = {
          id: m.id,
          name: m.name,
          description: m.description,
          due_date: a.due_date ?? null,
          deadline: a.deadline ?? null,
          unlock_date: a.unlock_date ?? null,
          training_type: tt,
          attempt_number: a.attempt_number ?? 1,
          probation_month: a.probation_month ?? null,
          total: m.videos?.length ?? 0,
          completed: 0,
        };
        if (!existing || priority(tt) > priority(existing.training_type)) {
          map.set(m.id, candidate);
        }
      }

      const moduleIds = Array.from(map.keys());
      if (moduleIds.length) {
        const { data: progress } = await supabase
          .from("video_progress")
          .select("video_id, completed, videos!inner(module_id)")
          .eq("user_id", user.id)
          .eq("completed", true)
          .in("videos.module_id", moduleIds);
        for (const p of progress ?? []) {
          const moduleId = (p.videos as { module_id: string }).module_id;
          const m = map.get(moduleId);
          if (m) m.completed++;
        }
      }

      setModules(Array.from(map.values()));
      setLoading(false);
    })();
  }, [user]);

  if (loading) return <p className="text-muted-foreground">{t("learning_loading")}</p>;

  const isLocked = (m: ModuleWithProgress) =>
    !!m.unlock_date && new Date(m.unlock_date) > new Date();

  const adhoc = modules.filter((m) => m.training_type === "adhoc");
  const probation = modules
    .filter((m) => m.training_type.startsWith("probation"))
    .sort((a, b) => (a.probation_month ?? 0) - (b.probation_month ?? 0));
  const standard = modules.filter(
    (m) => m.training_type === "standard" || m.training_type === undefined,
  );

  const unreadAdhoc = adhoc.length;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">{t("learning_title")}</h1>
        <p className="text-muted-foreground">{t("learning_subtitle")}</p>
      </div>

      {unreadAdhoc > 0 && !bannerDismissed && (
        <div className="mb-6 flex items-start justify-between gap-3 rounded-md border border-red-500/40 bg-red-500/5 p-4">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 text-red-600 dark:text-red-400" />
            <div>
              <p className="font-medium text-red-700 dark:text-red-300">
                You have {unreadAdhoc} new process change training assignment{unreadAdhoc !== 1 ? "s" : ""}.
              </p>
              <p className="text-sm text-red-700/80 dark:text-red-300/80">Please review them below.</p>
            </div>
          </div>
          <button
            onClick={() => {
              setBannerDismissed(true);
              document.getElementById("action-required")?.scrollIntoView({ behavior: "smooth" });
            }}
            className="rounded-md border border-red-500/40 px-3 py-1 text-sm font-medium text-red-700 hover:bg-red-500/10 dark:text-red-300"
          >
            View
          </button>
        </div>
      )}

      {adhoc.length > 0 && (
        <section id="action-required" className="mb-8">
          <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold text-red-700 dark:text-red-400">
            <AlertTriangle className="h-5 w-5" /> Action Required
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {adhoc.map((m) => (
              <AdhocCard key={m.id} m={m} />
            ))}
          </div>
        </section>
      )}

      {probation.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold text-amber-700 dark:text-amber-400">
            <ShieldAlert className="h-5 w-5" /> Probation Training
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {probation.map((m) => (
              <ProbationCard key={m.id} m={m} locked={isLocked(m)} />
            ))}
          </div>
        </section>
      )}

      {standard.length > 0 ? (
        <section>
          {(adhoc.length > 0 || probation.length > 0) && (
            <h2 className="mb-3 text-xl font-semibold">Modules</h2>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {standard.map((m) => (
              <StandardCard key={m.id} m={m} />
            ))}
          </div>
        </section>
      ) : (
        modules.length === 0 && (
          <Card className="p-10 text-center text-muted-foreground">{t("learning_empty")}</Card>
        )
      )}
    </div>
  );
}

function StandardCard({ m }: { m: ModuleWithProgress }) {
  const { t } = useT();
  const pct = m.total ? Math.round((m.completed / m.total) * 100) : 0;
  const overdue = m.due_date && new Date(m.due_date) < new Date() && pct < 100;
  return (
    <Link to="/learning/$moduleId" params={{ moduleId: m.id }}>
      <Card className="group h-full p-5 transition hover:border-primary hover:shadow-md">
        <div className="mb-3 flex items-start justify-between">
          <PlayCircle className="h-8 w-8 text-primary" />
          <div className="flex gap-1">
            {m.attempt_number > 1 && (
              <Badge className="bg-blue-500/15 text-blue-700 hover:bg-blue-500/15 dark:text-blue-400">
                <RotateCcw className="mr-1 h-3 w-3" /> Retake
              </Badge>
            )}
            {pct === 100 ? (
              <Badge className="bg-green-500 hover:bg-green-500">{t("learning_completed")}</Badge>
            ) : overdue ? (
              <Badge variant="destructive">{t("learning_overdue")}</Badge>
            ) : null}
          </div>
        </div>
        <h3 className="mb-1 font-semibold group-hover:text-primary">{m.name}</h3>
        <p className="mb-4 line-clamp-2 text-sm text-muted-foreground">
          {m.description || t("learning_no_description")}
        </p>
        <div className="space-y-2">
          <Progress value={pct} />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{t("learning_videos_count", { completed: m.completed, total: m.total })}</span>
            {m.due_date && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3 w-3" /> {format(new Date(m.due_date), "MMM d, yyyy")}
              </span>
            )}
          </div>
        </div>
      </Card>
    </Link>
  );
}

function ProbationCard({ m, locked }: { m: ModuleWithProgress; locked: boolean }) {
  const pct = m.total ? Math.round((m.completed / m.total) * 100) : 0;
  const monthLabel = m.probation_month ? `Month ${m.probation_month} of 3` : "Probation";
  if (locked && m.unlock_date) {
    const days = differenceInCalendarDays(new Date(m.unlock_date), new Date());
    return (
      <Card className="h-full border-amber-500/30 bg-amber-500/5 p-5 opacity-90">
        <div className="mb-3 flex items-start justify-between">
          <Lock className="h-8 w-8 text-amber-600 dark:text-amber-400" />
          <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
            {monthLabel}
          </Badge>
        </div>
        <h3 className="mb-1 font-semibold">{m.name}</h3>
        <p className="mb-3 text-sm text-amber-700 dark:text-amber-400">Unlocks in {days} day{days !== 1 ? "s" : ""}</p>
        <p className="text-xs text-muted-foreground">{format(new Date(m.unlock_date), "MMM d, yyyy")}</p>
      </Card>
    );
  }
  return (
    <Link to="/learning/$moduleId" params={{ moduleId: m.id }}>
      <Card className="group h-full border-amber-500/40 border-l-4 p-5 transition hover:shadow-md">
        <div className="mb-3 flex items-start justify-between">
          <PlayCircle className="h-8 w-8 text-amber-600 dark:text-amber-400" />
          <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
            {monthLabel}
          </Badge>
        </div>
        <h3 className="mb-1 font-semibold group-hover:text-amber-700 dark:group-hover:text-amber-400">{m.name}</h3>
        <p className="mb-4 line-clamp-2 text-sm text-muted-foreground">{m.description}</p>
        <Progress value={pct} />
        <p className="mt-2 text-xs text-muted-foreground">{m.completed}/{m.total} ({pct}%)</p>
      </Card>
    </Link>
  );
}

function AdhocCard({ m }: { m: ModuleWithProgress }) {
  const pct = m.total ? Math.round((m.completed / m.total) * 100) : 0;
  const deadline = m.deadline ? new Date(m.deadline) : null;
  const days = deadline ? differenceInCalendarDays(deadline, new Date()) : null;
  const overdue = days !== null && days < 0 && pct < 100;
  return (
    <Link to="/learning/$moduleId" params={{ moduleId: m.id }}>
      <Card className="group h-full border-l-4 border-red-500/60 bg-red-500/5 p-5 transition hover:shadow-md">
        <div className="mb-3 flex items-start justify-between">
          <span className="inline-flex h-3 w-3 rounded-full bg-red-500" aria-hidden />
          <Badge variant="destructive">Process Change</Badge>
        </div>
        <h3 className="mb-1 font-semibold group-hover:text-red-700 dark:group-hover:text-red-400">{m.name}</h3>
        <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">{m.description}</p>
        {deadline && (
          <p className={`mb-3 text-sm font-semibold ${overdue ? "text-red-700 dark:text-red-400" : "text-red-600/90 dark:text-red-400/90"}`}>
            {overdue
              ? `Overdue by ${Math.abs(days!)} day${Math.abs(days!) !== 1 ? "s" : ""}`
              : days === 0
                ? "Due today"
                : `Due in ${days} day${days !== 1 ? "s" : ""}`}
          </p>
        )}
        <Progress value={pct} />
        <p className="mt-2 text-xs text-muted-foreground">{m.completed}/{m.total} ({pct}%)</p>
      </Card>
    </Link>
  );
}
