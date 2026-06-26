import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useT, LANGUAGES, type LangCode } from "@/lib/i18n";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  Eye,
  FileText,
  HelpCircle,
  Lock,
  PlayCircle,
  Languages,
  ClipboardList,
  Upload,
  RotateCcw,
  ChevronDown,
} from "lucide-react";
import { QuizRunner } from "@/components/learning/QuizRunner";
import { toast } from "sonner";
import { recordAssignmentSubmission } from "@/lib/training.functions";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/learning/$moduleId")({
  component: PlayerPage,
});

type Faq = { id: string; question: string; answer: string };
type Doc = { id: string; title: string; storage_path: string; file_size: number | null };
type Quiz = { id: string; title: string; description: string | null; passing_score: number; max_attempts: number; order_index: number };
type Video = { id: string; title: string; description: string | null; storage_path: string; order_index: number };
type LangSource = { video_id: string; language: LangCode; storage_path: string };
type Enrollment = {
  id: string;
  training_type: "standard" | "probation_m1" | "probation_m2" | "probation_m3" | "adhoc";
  attempt_number: number;
  probation_month: number | null;
  deadline: string | null;
};
type Submission = {
  id: string;
  attempt_number: number;
  file_url: string;
  file_name: string;
  submitted_at: string;
};

function PlayerPage() {
  const { moduleId } = Route.useParams();
  const { user } = useAuth();
  const { t, language: uiLanguage } = useT();
  const [module, setModule] = useState<{ name: string; description: string | null } | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [sources, setSources] = useState<LangSource[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [passedQuizIds, setPassedQuizIds] = useState<Set<string>>(new Set());
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeLang, setActiveLang] = useState<LangCode>("en");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [previousAttempts, setPreviousAttempts] = useState<Enrollment[]>([]);
  const submitFn = useServerFn(recordAssignmentSubmission);
  const markedRef = useRef<Set<string>>(new Set());
  const maxWatchedRef = useRef<Map<string, number>>(new Map());
  const lastTimeRef = useRef<number>(0);
  const resumeAtRef = useRef<number>(0);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    (async () => {
      const { data: m } = await supabase.from("modules").select("name, description").eq("id", moduleId).single();
      setModule(m);
      const { data: vs } = await supabase
        .from("videos")
        .select("id, title, description, storage_path, order_index")
        .eq("module_id", moduleId)
        .order("order_index");
      setVideos(vs ?? []);
      const ids = (vs ?? []).map((v) => v.id);
      if (ids.length > 0) {
        const { data: ls } = await supabase
          .from("video_language_sources")
          .select("video_id, language, storage_path")
          .in("video_id", ids);
        setSources((ls ?? []) as LangSource[]);
      } else {
        setSources([]);
      }
      if (vs?.length) setActiveId(vs[0].id);
      const { data: fs } = await supabase
        .from("module_faqs")
        .select("id, question, answer")
        .eq("module_id", moduleId)
        .order("order_index");
      setFaqs(fs ?? []);
      const { data: ds } = await supabase
        .from("module_documents")
        .select("id, title, storage_path, file_size")
        .eq("module_id", moduleId)
        .order("created_at");
      setDocs(ds ?? []);
      const { data: qz } = await supabase
        .from("module_quizzes")
        .select("id, title, description, passing_score, max_attempts, order_index")
        .eq("module_id", moduleId)
        .order("order_index");
      setQuizzes((qz ?? []) as Quiz[]);
      if (user) {
        const { data: prog } = await supabase
          .from("video_progress")
          .select("video_id")
          .eq("user_id", user.id)
          .eq("completed", true)
          .in("video_id", (vs ?? []).map((v) => v.id));
        setCompleted(new Set((prog ?? []).map((p) => p.video_id)));
        const quizIds = (qz ?? []).map((q) => q.id);
        if (quizIds.length) {
          const { data: at } = await supabase
            .from("quiz_attempts")
            .select("quiz_id, passed")
            .eq("user_id", user.id)
            .in("quiz_id", quizIds);
          setPassedQuizIds(new Set((at ?? []).filter((a) => a.passed).map((a) => a.quiz_id)));
        }

        // Enrollment(s) for this user+module
        const { data: enrs } = await supabase
          .from("module_assignments")
          .select("id, training_type, attempt_number, attempt_status, probation_month, deadline")
          .eq("user_id", user.id)
          .eq("module_id", moduleId)
          .order("attempt_number", { ascending: false });
        const active = (enrs ?? []).find((e) => e.attempt_status === "active");
        if (active) {
          setEnrollment({
            id: active.id,
            training_type: (active.training_type ?? "standard") as Enrollment["training_type"],
            attempt_number: active.attempt_number ?? 1,
            probation_month: active.probation_month ?? null,
            deadline: active.deadline ?? null,
          });
        }
        setPreviousAttempts(
          (enrs ?? [])
            .filter((e) => e.attempt_status === "archived")
            .map((e) => ({
              id: e.id,
              training_type: (e.training_type ?? "standard") as Enrollment["training_type"],
              attempt_number: e.attempt_number ?? 1,
              probation_month: e.probation_month ?? null,
              deadline: e.deadline ?? null,
            })),
        );

        const enrollmentIds = (enrs ?? []).map((e) => e.id);
        if (enrollmentIds.length) {
          const { data: subs } = await supabase
            .from("assignment_submissions")
            .select("id, attempt_number, file_url, file_name, submitted_at, enrollment_id")
            .in("enrollment_id", enrollmentIds)
            .order("submitted_at", { ascending: false });
          setSubmissions((subs ?? []) as Submission[]);
        }
      }
    })();
  }, [moduleId, user]);

  // Available languages for the active video
  const activeLanguages = useMemo(
    () => (activeId ? sources.filter((s) => s.video_id === activeId).map((s) => s.language) : []),
    [activeId, sources],
  );

  // Pick a sensible default language when active video changes
  useEffect(() => {
    if (!activeId || activeLanguages.length === 0) return;
    const pick: LangCode = activeLanguages.includes(uiLanguage)
      ? uiLanguage
      : activeLanguages.includes("en")
        ? "en"
        : activeLanguages[0];
    setActiveLang(pick);
    resumeAtRef.current = 0;
    maxWatchedRef.current.set(activeId, 0);
    lastTimeRef.current = 0;
  }, [activeId, activeLanguages, uiLanguage]);

  // Resolve signed URL whenever active video or language changes
  useEffect(() => {
    if (!activeId) return;
    const src = sources.find((s) => s.video_id === activeId && s.language === activeLang);
    // Fallback to legacy storage_path on the video row if no language source exists yet
    const fallback = videos.find((v) => v.id === activeId)?.storage_path;
    const path = src?.storage_path ?? fallback;
    if (!path) { setVideoUrl(null); return; }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.storage.from("training-videos").createSignedUrl(path, 60 * 60);
      if (!cancelled) setVideoUrl(data?.signedUrl ?? null);
    })();
    return () => { cancelled = true; };
  }, [activeId, activeLang, sources, videos]);

  const markComplete = async (videoId: string) => {
    if (!user || markedRef.current.has(videoId) || completed.has(videoId)) return;
    markedRef.current.add(videoId);
    await supabase.from("video_progress").upsert(
      { user_id: user.id, video_id: videoId, completed: true, completed_at: new Date().toISOString() },
      { onConflict: "user_id,video_id" },
    );
    setCompleted((s) => new Set(s).add(videoId));
  };

  const switchLanguage = (lang: LangCode) => {
    if (lang === activeLang) return;
    // Remember current time, swap source, restore on metadata load
    const el = videoElRef.current;
    resumeAtRef.current = el?.currentTime ?? 0;
    setActiveLang(lang);
  };

  const activeVideo = videos.find((v) => v.id === activeId);
  const activeQuiz = quizzes.find((q) => q.id === activeQuizId);

  return (
    <div>
      <Link to="/learning" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {t("player_back")}
      </Link>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h1 className="text-3xl font-bold">{module?.name}</h1>
        {enrollment?.training_type.startsWith("probation") && enrollment.probation_month && (
          <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
            Probation · Month {enrollment.probation_month}
          </Badge>
        )}
        {enrollment?.training_type === "adhoc" && (
          <Badge variant="destructive">Process Change</Badge>
        )}
        {enrollment && enrollment.attempt_number > 1 && (
          <Badge className="bg-blue-500/15 text-blue-700 hover:bg-blue-500/15 dark:text-blue-400">
            <RotateCcw className="mr-1 h-3 w-3" /> Attempt {enrollment.attempt_number}
          </Badge>
        )}
      </div>
      <p className="mb-6 text-muted-foreground">{module?.description}</p>

      {enrollment?.training_type === "adhoc" && enrollment.deadline && (
        <div className="mb-4 rounded-md border border-red-500/40 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-400">
          This process change training must be completed by{" "}
          <strong>{format(new Date(enrollment.deadline), "MMM d, yyyy")}</strong>.
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div>
          {activeQuiz && user ? (
            <QuizRunner
              quiz={activeQuiz}
              userId={user.id}
              onPassed={() => setPassedQuizIds((s) => new Set(s).add(activeQuiz.id))}
            />
          ) : activeVideo && videoUrl ? (
            <div className="overflow-hidden rounded-lg border bg-black">
              {(() => {
                const locked = !completed.has(activeVideo.id);
                return (
                  <>
                    <video
                      ref={videoElRef}
                      key={`${activeVideo.id}:${activeLang}`}
                      src={videoUrl}
                      controls
                      controlsList={locked ? "nodownload noplaybackrate" : "nodownload"}
                      disablePictureInPicture={locked}
                      onContextMenu={(e) => locked && e.preventDefault()}
                      className="aspect-video w-full"
                      onLoadedMetadata={(e) => {
                        lastTimeRef.current = 0;
                        const resume = resumeAtRef.current;
                        if (resume > 0) {
                          const el = e.currentTarget;
                          try {
                            el.currentTime = Math.min(resume, (el.duration || resume) - 0.1);
                          } catch {}
                          // Pre-seed max-watched so seek lock allows the restored position
                          maxWatchedRef.current.set(activeVideo.id, resume);
                          lastTimeRef.current = resume;
                          resumeAtRef.current = 0;
                        }
                      }}
                      onTimeUpdate={(e) => {
                        const el = e.currentTarget;
                        const time = el.currentTime;
                        if (locked && time - lastTimeRef.current < 1.5 && time >= lastTimeRef.current) {
                          const prev = maxWatchedRef.current.get(activeVideo.id) ?? 0;
                          if (time > prev) maxWatchedRef.current.set(activeVideo.id, time);
                        }
                        lastTimeRef.current = time;
                        if (el.duration && time / el.duration >= 0.95) {
                          markComplete(activeVideo.id);
                        }
                      }}
                      onSeeking={(e) => {
                        if (!locked) return;
                        const el = e.currentTarget;
                        const max = maxWatchedRef.current.get(activeVideo.id) ?? 0;
                        if (el.currentTime > max + 0.5) {
                          el.currentTime = max;
                        }
                      }}
                    />
                    <div className="bg-card p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold">{activeVideo.title}</h3>
                          {activeVideo.description && <p className="mt-1 text-sm text-muted-foreground">{activeVideo.description}</p>}
                        </div>
                        {activeLanguages.length > 1 && (
                          <div className="flex items-center gap-1.5">
                            <Languages className="h-4 w-4 text-muted-foreground" />
                            <div className="flex flex-wrap gap-1">
                              {LANGUAGES.filter((l) => activeLanguages.includes(l.code)).map((l) => (
                                <button
                                  key={l.code}
                                  onClick={() => switchLanguage(l.code)}
                                  className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                                    activeLang === l.code
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  {l.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      {locked && (
                        <p className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Lock className="h-3 w-3" />
                          {t("player_lock_notice")}
                        </p>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          ) : (
            <Card className="flex aspect-video items-center justify-center text-muted-foreground">
              {videos.length === 0 ? t("player_no_videos") : t("player_loading_video")}
            </Card>
          )}
        </div>
        <Card className="p-3">
          <h3 className="mb-2 px-2 text-sm font-semibold uppercase text-muted-foreground">{t("player_videos")}</h3>
          <div className="space-y-1">
            {videos.map((v, i) => {
              const isActive = v.id === activeId && !activeQuizId;
              const isDone = completed.has(v.id);
              return (
                <button
                  key={v.id}
                  onClick={() => { setActiveQuizId(null); setActiveId(v.id); }}
                  className={`flex w-full items-start gap-2 rounded-md p-2 text-left text-sm ${
                    isActive ? "bg-accent" : "hover:bg-accent/50"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                  ) : isActive ? (
                    <PlayCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="flex-1">
                    <span className="block font-medium">{i + 1}. {v.title}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {quizzes.length > 0 && (
            <>
              <h3 className="mb-2 mt-4 px-2 text-sm font-semibold uppercase text-muted-foreground">Quizzes</h3>
              <div className="space-y-1">
                {quizzes.map((q) => {
                  const isActive = q.id === activeQuizId;
                  const passed = passedQuizIds.has(q.id);
                  return (
                    <button
                      key={q.id}
                      onClick={() => { setActiveId(null); setActiveQuizId(q.id); }}
                      className={`flex w-full items-start gap-2 rounded-md p-2 text-left text-sm ${
                        isActive ? "bg-accent" : "hover:bg-accent/50"
                      }`}
                    >
                      {passed ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                      ) : (
                        <ClipboardList className={`mt-0.5 h-4 w-4 shrink-0 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                      )}
                      <span className="flex-1">
                        <span className="block font-medium">{q.title}</span>
                        <span className="block text-xs text-muted-foreground">Pass {q.passing_score}%</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </Card>
      </div>

      {(docs.length > 0 || faqs.length > 0) && (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {docs.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
                <FileText className="h-5 w-5" /> {t("player_documents")}
              </h2>
              <div className="space-y-2">
                {docs.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
                    <div className="flex items-center gap-3">
                      <FileText className="h-5 w-5 text-primary/70" />
                      <div>
                        <p className="text-sm font-medium">{d.title}</p>
                        <p className="text-xs text-muted-foreground">PDF{d.file_size ? ` · ${(d.file_size / 1024 / 1024).toFixed(1)} MB` : ""}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={async () => {
                        const { data, error } = await supabase.storage.from("module-documents").createSignedUrl(d.storage_path, 60);
                        if (error || !data?.signedUrl) return toast.error(error?.message ?? t("player_view_error"));
                        window.open(data.signedUrl, "_blank");
                      }}>
                        <Eye className="mr-1 h-3 w-3" /> {t("player_view")}
                      </Button>
                      <Button size="sm" variant="outline" onClick={async () => {
                        const { data, error } = await supabase.storage.from("module-documents").createSignedUrl(d.storage_path, 60, { download: d.title.endsWith(".pdf") ? d.title : `${d.title}.pdf` });
                        if (error || !data?.signedUrl) return toast.error(error?.message ?? t("player_download_error"));
                        window.open(data.signedUrl, "_blank");
                      }}>
                        <Download className="mr-1 h-3 w-3" /> {t("player_download")}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {faqs.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
                <HelpCircle className="h-5 w-5" /> {t("player_faqs")}
              </h2>
              <Accordion type="single" collapsible className="w-full">
                {faqs.map((f) => (
                  <AccordionItem key={f.id} value={f.id}>
                    <AccordionTrigger className="text-left">{f.question}</AccordionTrigger>
                    <AccordionContent className="whitespace-pre-wrap text-muted-foreground">{f.answer}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Card>
          )}
        </div>
      )}

      {enrollment && user && (
        <AssignmentSubmissionSection
          enrollment={enrollment}
          userId={user.id}
          quizzesPassed={quizzes.length > 0 && quizzes.every((q) => passedQuizIds.has(q.id))}
          submissions={submissions.filter((s) => s.attempt_number === enrollment.attempt_number)}
          previousSubmissions={submissions.filter((s) => s.attempt_number < enrollment.attempt_number)}
          previousAttempts={previousAttempts}
          onSubmitted={async (file_url, file_name) => {
            try {
              await submitFn({ data: { enrollment_id: enrollment.id, file_url, file_name } });
              toast.success("Assignment submitted successfully");
              const { data: subs } = await supabase
                .from("assignment_submissions")
                .select("id, attempt_number, file_url, file_name, submitted_at")
                .eq("enrollment_id", enrollment.id)
                .order("submitted_at", { ascending: false });
              setSubmissions((prev) => {
                const others = prev.filter((s) => !(subs ?? []).some((n) => n.id === s.id));
                return [...others, ...((subs ?? []) as Submission[])];
              });
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        />
      )}
    </div>
  );
}

function AssignmentSubmissionSection({
  enrollment,
  userId,
  quizzesPassed,
  submissions,
  previousSubmissions,
  previousAttempts,
  onSubmitted,
}: {
  enrollment: Enrollment;
  userId: string;
  quizzesPassed: boolean;
  submissions: Submission[];
  previousSubmissions: Submission[];
  previousAttempts: Enrollment[];
  onSubmitted: (file_url: string, file_name: string) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const isProbation = enrollment.training_type.startsWith("probation");
  const showSection = isProbation; // Submission required for probation modules
  const current = submissions[0];

  if (!showSection && previousSubmissions.length === 0 && previousAttempts.length === 0) {
    return null;
  }

  const upload = async () => {
    if (!file) return toast.error("Choose a file first");
    if (file.size > 20 * 1024 * 1024) return toast.error("File must be 20 MB or smaller");
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "bin";
      const path = `${userId}/${enrollment.id}/${enrollment.attempt_number}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("assignment-submissions")
        .upload(path, file, { upsert: false, contentType: file.type || "application/octet-stream" });
      if (error) throw new Error(error.message);
      await onSubmitted(path, file.name);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const openSubmission = async (storagePath: string) => {
    const { data, error } = await supabase.storage
      .from("assignment-submissions")
      .createSignedUrl(storagePath, 60);
    if (error || !data?.signedUrl) return toast.error(error?.message ?? "Could not open file");
    window.open(data.signedUrl, "_blank");
  };

  return (
    <div className="mt-8 space-y-4">
      {showSection && (
        <Card className="border-amber-500/30 p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold">
            <Upload className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            {enrollment.probation_month ? `Month ${enrollment.probation_month} Assignment` : "Assignment Submission"}
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Upload your completed assignment for this module.
          </p>

          {quizzesPassed && !current && (
            <div className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
              Quiz complete — please submit your assignment to finish this month.
            </div>
          )}

          {current ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-md border p-3 text-sm">
                <div>
                  <div className="font-medium">{current.file_name}</div>
                  <div className="text-xs text-muted-foreground">
                    Submitted {format(new Date(current.submitted_at), "MMM d, yyyy 'at' h:mm a")}
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => openSubmission(current.file_url)}>
                  <Eye className="mr-1 h-3 w-3" /> View
                </Button>
              </div>
              <details>
                <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">Resubmit</summary>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.doc,.docx,image/*"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="max-w-sm"
                  />
                  <Button onClick={upload} disabled={!file || uploading}>
                    {uploading ? "Uploading…" : "Resubmit"}
                  </Button>
                </div>
              </details>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                ref={fileRef}
                type="file"
                accept=".pdf,.doc,.docx,image/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="max-w-sm"
              />
              <Button onClick={upload} disabled={!file || uploading}>
                <Upload className="mr-1 h-4 w-4" /> {uploading ? "Uploading…" : "Submit"}
              </Button>
            </div>
          )}
        </Card>
      )}

      {previousAttempts.length > 0 && (
        <Collapsible>
          <Card className="p-0">
            <CollapsibleTrigger className="flex w-full items-center justify-between p-4 text-left">
              <div className="text-sm font-medium">Previous attempt{previousAttempts.length > 1 ? "s" : ""}</div>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </CollapsibleTrigger>
            <CollapsibleContent className="border-t px-4 pb-4 pt-3">
              <div className="space-y-3 text-sm">
                {previousAttempts.map((a) => {
                  const sub = previousSubmissions.find((s) => s.attempt_number === a.attempt_number);
                  return (
                    <div key={a.id} className="rounded-md border p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <Badge variant="outline">Attempt {a.attempt_number}</Badge>
                        <span className="text-xs text-muted-foreground">Archived</span>
                      </div>
                      {sub ? (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">
                            Submission: {sub.file_name} · {format(new Date(sub.submitted_at), "MMM d, yyyy")}
                          </span>
                          <Button size="sm" variant="ghost" onClick={() => openSubmission(sub.file_url)}>
                            <Eye className="mr-1 h-3 w-3" /> View
                          </Button>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">No file submitted</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      )}
    </div>
  );
}
