import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Pencil, Plus, Trash2, Upload, Save, X, FileText, HelpCircle, Download, Eye, Check } from "lucide-react";
import { toast } from "sonner";
import { LANGUAGES, type LangCode } from "@/lib/i18n";

const TRAINING_TYPE_LABELS: Record<string, string> = {
  standard: "Standard",
  probation_m1: "Probation · Month 1",
  probation_m2: "Probation · Month 2",
  probation_m3: "Probation · Month 3",
  adhoc: "Ad-hoc (Process Change)",
};

export const Route = createFileRoute("/_authenticated/admin/modules/$id/")({
  component: ModuleDetail,
});

type Quiz = { id: string; title: string; description: string | null; passing_score: number; max_attempts: number; order_index: number };

type Video = { id: string; title: string; description: string | null; storage_path: string; order_index: number };
type Faq = { id: string; question: string; answer: string; order_index: number };
type Doc = { id: string; title: string; storage_path: string; file_size: number | null; mime_type: string | null };
type LangSource = { id: string; video_id: string; language: LangCode; storage_path: string; file_size: number | null };

function ModuleDetail() {
  const { id } = Route.useParams();
  const [module, setModule] = useState<{ name: string; description: string | null; training_type: string } | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [sources, setSources] = useState<LangSource[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [quizDialogOpen, setQuizDialogOpen] = useState(false);
  const [newQuizTitle, setNewQuizTitle] = useState("");
  const [editingModule, setEditingModule] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [trainingType, setTrainingType] = useState<string>("standard");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uTitle, setUTitle] = useState("");
  const [uDesc, setUDesc] = useState("");
  const [uLangFiles, setULangFiles] = useState<Record<LangCode, File | null>>({
    en: null, hi: null, kn: null, ta: null, te: null,
  });
  const [uploading, setUploading] = useState(false);
  const uFileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [editVideoDesc, setEditVideoDesc] = useState("");

  // Per-language upload state
  const [langUploading, setLangUploading] = useState<string | null>(null); // `${videoId}:${lang}`
  const langFileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // FAQs
  const [faqOpen, setFaqOpen] = useState(false);
  const [faqQ, setFaqQ] = useState("");
  const [faqA, setFaqA] = useState("");
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);

  // Documents
  const [docOpen, setDocOpen] = useState(false);
  const [docTitle, setDocTitle] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docUploading, setDocUploading] = useState(false);
  const docFileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    const { data: m } = await supabase.from("modules").select("name, description, training_type").eq("id", id).single();
    setModule(m);
    setName(m?.name ?? ""); setDesc(m?.description ?? ""); setTrainingType(m?.training_type ?? "standard");
    const { data: v } = await supabase.from("videos").select("*").eq("module_id", id).order("order_index");
    setVideos(v ?? []);
    const videoIds = (v ?? []).map((x) => x.id);
    if (videoIds.length > 0) {
      const { data: s } = await supabase
        .from("video_language_sources")
        .select("id, video_id, language, storage_path, file_size")
        .in("video_id", videoIds);
      setSources((s ?? []) as LangSource[]);
    } else {
      setSources([]);
    }
    const { data: f } = await supabase.from("module_faqs").select("id, question, answer, order_index").eq("module_id", id).order("order_index");
    setFaqs(f ?? []);
    const { data: d } = await supabase.from("module_documents").select("id, title, storage_path, file_size, mime_type").eq("module_id", id).order("created_at");
    setDocs(d ?? []);
    const { data: qz } = await supabase.from("module_quizzes").select("id, title, description, passing_score, max_attempts, order_index").eq("module_id", id).order("order_index");
    setQuizzes((qz ?? []) as Quiz[]);
  };
  useEffect(() => { load(); }, [id]);

  const saveModule = async () => {
    const { error } = await supabase.from("modules").update({ name, description: desc, training_type: trainingType as "standard" | "probation_m1" | "probation_m2" | "probation_m3" | "adhoc" }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Module updated");
    setEditingModule(false);
    load();
  };

  // Uploads a language file and upserts its video_language_sources row.
  // For replacements, removes the prior storage object.
  const uploadVariantFor = async (
    videoId: string,
    lang: LangCode,
    file: File,
    prevPath?: string | null,
  ) => {
    const ext = file.name.split(".").pop();
    const path = `${id}/${videoId}/${lang}.${ext}`;
    if (prevPath && prevPath !== path) {
      await supabase.storage.from("training-videos").remove([prevPath]);
    }
    const { error: upErr } = await supabase.storage
      .from("training-videos")
      .upload(path, file, { upsert: true });
    if (upErr) throw new Error(upErr.message);
    const { error: sErr } = await supabase
      .from("video_language_sources")
      .upsert(
        { video_id: videoId, language: lang, storage_path: path, file_size: file.size },
        { onConflict: "video_id,language" },
      );
    if (sErr) throw new Error(sErr.message);
    return path;
  };

  const uploadVideo = async () => {
    const enFile = uLangFiles.en;
    if (!enFile || !uTitle.trim()) return toast.error("Title and English video file are required");
    setUploading(true);
    try {
      const videoId = crypto.randomUUID();
      const ext = enFile.name.split(".").pop();
      const enPath = `${id}/${videoId}/en.${ext}`;
      const { error: upErr } = await supabase.storage.from("training-videos").upload(enPath, enFile);
      if (upErr) throw new Error(upErr.message);
      const { error: insErr } = await supabase.from("videos").insert({
        id: videoId,
        module_id: id,
        title: uTitle.trim(),
        description: uDesc.trim() || null,
        storage_path: enPath,
        order_index: videos.length,
      });
      if (insErr) throw new Error(insErr.message);
      const { error: srcErr } = await supabase.from("video_language_sources").insert({
        video_id: videoId, language: "en", storage_path: enPath, file_size: enFile.size,
      });
      if (srcErr) throw new Error(srcErr.message);

      // Upload optional language variants
      const optional: LangCode[] = ["hi", "kn", "ta", "te"];
      const failures: string[] = [];
      let extraOk = 0;
      for (const lang of optional) {
        const file = uLangFiles[lang];
        if (!file) continue;
        try {
          await uploadVariantFor(videoId, lang, file);
          extraOk++;
        } catch (e) {
          failures.push(LANGUAGES.find((l) => l.code === lang)?.label ?? lang);
          console.error(`Failed to upload ${lang} variant`, e);
        }
      }
      if (failures.length > 0) {
        toast.warning(
          `Video saved${extraOk ? ` with ${extraOk} extra language${extraOk > 1 ? "s" : ""}` : ""}. Failed: ${failures.join(", ")}. You can retry from the video card.`,
        );
      } else {
        toast.success(
          extraOk > 0
            ? `Video uploaded with ${extraOk + 1} language${extraOk + 1 > 1 ? "s" : ""}`
            : "Video uploaded",
        );
      }
      setUploadOpen(false);
      setUTitle(""); setUDesc("");
      setULangFiles({ en: null, hi: null, kn: null, ta: null, te: null });
      Object.values(uFileRefs.current).forEach((r) => { if (r) r.value = ""; });
      load();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Upload failed";
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const removeVideo = async (v: Video) => {
    if (!confirm("Delete this video and all its language variants?")) return;
    const vidSources = sources.filter((s) => s.video_id === v.id);
    const paths = Array.from(new Set([v.storage_path, ...vidSources.map((s) => s.storage_path)].filter(Boolean)));
    if (paths.length) await supabase.storage.from("training-videos").remove(paths);
    const { error } = await supabase.from("videos").delete().eq("id", v.id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  };

  const saveVideoDesc = async (vid: string) => {
    const { error } = await supabase.from("videos").update({ description: editVideoDesc }).eq("id", vid);
    if (error) return toast.error(error.message);
    toast.success("Saved");
    setEditingVideoId(null);
    load();
  };

  const uploadLang = async (video: Video, lang: LangCode, file: File) => {
    const key = `${video.id}:${lang}`;
    setLangUploading(key);
    try {
      const existing = sources.find((s) => s.video_id === video.id && s.language === lang);
      await uploadVariantFor(video.id, lang, file, existing?.storage_path ?? null);
      toast.success(`${LANGUAGES.find((l) => l.code === lang)?.label} uploaded`);
      const ref = langFileRefs.current[key];
      if (ref) ref.value = "";
      load();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setLangUploading(null);
    }
  };

  const deleteLang = async (video: Video, lang: LangCode) => {
    const existing = sources.find((s) => s.video_id === video.id && s.language === lang);
    if (!existing) return;
    if (lang === "en") return toast.error("English is required and cannot be deleted");
    if (!confirm(`Delete ${LANGUAGES.find((l) => l.code === lang)?.label} variant?`)) return;
    await supabase.storage.from("training-videos").remove([existing.storage_path]);
    const { error } = await supabase.from("video_language_sources").delete().eq("id", existing.id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  };

  // FAQ handlers
  const openNewFaq = () => { setEditingFaqId(null); setFaqQ(""); setFaqA(""); setFaqOpen(true); };
  const openEditFaq = (f: Faq) => { setEditingFaqId(f.id); setFaqQ(f.question); setFaqA(f.answer); setFaqOpen(true); };
  const saveFaq = async () => {
    if (!faqQ.trim() || !faqA.trim()) return toast.error("Question and answer are required");
    if (editingFaqId) {
      const { error } = await supabase.from("module_faqs").update({ question: faqQ.trim(), answer: faqA.trim() }).eq("id", editingFaqId);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("module_faqs").insert({
        module_id: id, question: faqQ.trim(), answer: faqA.trim(), order_index: faqs.length,
      });
      if (error) return toast.error(error.message);
    }
    toast.success("Saved");
    setFaqOpen(false);
    load();
  };
  const deleteFaq = async (fid: string) => {
    if (!confirm("Delete this FAQ?")) return;
    const { error } = await supabase.from("module_faqs").delete().eq("id", fid);
    if (error) return toast.error(error.message);
    toast.success("Deleted"); load();
  };

  // Document handlers
  const uploadDoc = async () => {
    if (!docFile || !docTitle.trim()) return toast.error("Title and file are required");
    if (docFile.type !== "application/pdf") return toast.error("Only PDF files are allowed");
    if (docFile.size > 20 * 1024 * 1024) return toast.error("File must be 20 MB or smaller");
    setDocUploading(true);
    const path = `${id}/${crypto.randomUUID()}.pdf`;
    const { error: upErr } = await supabase.storage.from("module-documents").upload(path, docFile, { contentType: "application/pdf" });
    if (upErr) { setDocUploading(false); return toast.error(upErr.message); }
    const { error: insErr } = await supabase.from("module_documents").insert({
      module_id: id, title: docTitle.trim(), storage_path: path, file_size: docFile.size, mime_type: "application/pdf",
    });
    setDocUploading(false);
    if (insErr) return toast.error(insErr.message);
    toast.success("Document uploaded");
    setDocOpen(false); setDocTitle(""); setDocFile(null);
    if (docFileRef.current) docFileRef.current.value = "";
    load();
  };
  const deleteDoc = async (d: Doc) => {
    if (!confirm("Delete this document?")) return;
    await supabase.storage.from("module-documents").remove([d.storage_path]);
    const { error } = await supabase.from("module_documents").delete().eq("id", d.id);
    if (error) return toast.error(error.message);
    toast.success("Deleted"); load();
  };
  const viewDoc = async (d: Doc) => {
    const { data, error } = await supabase.storage.from("module-documents").createSignedUrl(d.storage_path, 60);
    if (error || !data?.signedUrl) return toast.error(error?.message ?? "Could not get view link");
    window.open(data.signedUrl, "_blank");
  };
  const downloadDoc = async (d: Doc) => {
    const filename = d.title.toLowerCase().endsWith(".pdf") ? d.title : `${d.title}.pdf`;
    const { data, error } = await supabase.storage.from("module-documents").createSignedUrl(d.storage_path, 60, { download: filename });
    if (error || !data?.signedUrl) return toast.error(error?.message ?? "Could not get download link");
    window.open(data.signedUrl, "_blank");
  };
  const fmtSize = (n: number | null) => {
    if (!n) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
  };

  const createQuiz = async () => {
    if (!newQuizTitle.trim()) return toast.error("Title required");
    const { error } = await supabase.from("module_quizzes").insert({
      module_id: id, title: newQuizTitle.trim(), order_index: quizzes.length,
    });
    if (error) return toast.error(error.message);
    toast.success("Quiz created");
    setNewQuizTitle(""); setQuizDialogOpen(false); load();
  };
  const deleteQuiz = async (qid: string) => {
    if (!confirm("Delete this quiz and all its questions?")) return;
    const { error } = await supabase.from("module_quizzes").delete().eq("id", qid);
    if (error) return toast.error(error.message);
    toast.success("Deleted"); load();
  };



  return (
    <div>
      <Link to="/admin/modules" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Modules
      </Link>

      <Card className="mb-6 p-5">
        {editingModule ? (
          <div className="space-y-3">
            <Input value={name} onChange={(e) => setName(e.target.value)} className="text-lg font-semibold" />
            <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} />
            <div>
              <Label>Training type</Label>
              <Select value={trainingType} onValueChange={setTrainingType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TRAINING_TYPE_LABELS).map(([v, label]) => (
                    <SelectItem key={v} value={v}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button onClick={saveModule}><Save className="mr-1 h-4 w-4" /> Save</Button>
              <Button variant="ghost" onClick={() => { setEditingModule(false); setName(module?.name ?? ""); setDesc(module?.description ?? ""); setTrainingType(module?.training_type ?? "standard"); }}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <h1 className="text-2xl font-bold">{module?.name}</h1>
                {module?.training_type && module.training_type !== "standard" && (
                  <Badge variant="outline">{TRAINING_TYPE_LABELS[module.training_type] ?? module.training_type}</Badge>
                )}
              </div>
              <p className="text-muted-foreground">{module?.description || "No description"}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditingModule(true)}>
              <Pencil className="mr-1 h-4 w-4" /> Edit
            </Button>
          </div>
        )}
      </Card>


      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Videos ({videos.length})</h2>
        <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-1 h-4 w-4" /> Add Video</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Add Video</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Title</Label><Input value={uTitle} onChange={(e) => setUTitle(e.target.value)} /></div>
              <div><Label>Description</Label><Textarea value={uDesc} onChange={(e) => setUDesc(e.target.value)} /></div>
              <div className="space-y-2">
                <Label>Language variants</Label>
                <div className="divide-y rounded-md border">
                  {LANGUAGES.map((l) => {
                    const file = uLangFiles[l.code];
                    const required = l.code === "en";
                    return (
                      <div key={l.code} className="flex flex-wrap items-center gap-3 px-3 py-2">
                        <div className="min-w-[110px] text-sm">
                          <span className="font-medium">{l.label}</span>
                          {required && <span className="ml-1 text-xs text-muted-foreground">(required)</span>}
                        </div>
                        <Input
                          ref={(el) => { uFileRefs.current[l.code] = el; }}
                          type="file"
                          accept="video/mp4,video/*"
                          className="flex-1 min-w-[180px]"
                          onChange={(e) => setULangFiles((m) => ({ ...m, [l.code]: e.target.files?.[0] ?? null }))}
                        />
                        {file && (
                          <button
                            type="button"
                            onClick={() => {
                              setULangFiles((m) => ({ ...m, [l.code]: null }));
                              const r = uFileRefs.current[l.code];
                              if (r) r.value = "";
                            }}
                            className="text-xs text-muted-foreground hover:text-foreground"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">English is required. Other languages are optional and can also be added or replaced later.</p>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={uploadVideo} disabled={uploading || !uTitle.trim() || !uLangFiles.en}>
                {uploading ? "Uploading…" : <><Upload className="mr-1 h-4 w-4" /> Save</>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {videos.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">No videos yet</Card>
      ) : (
        <div className="space-y-4">
          {videos.map((v) => {
            const vidSources = sources.filter((s) => s.video_id === v.id);
            return (
              <Card key={v.id} className="overflow-hidden">
                <div className="grid gap-0 md:grid-cols-[280px_1fr]">
                  <div className="p-4">
                    <h3 className="mb-1 font-semibold">{v.title}</h3>
                    {editingVideoId === v.id ? (
                      <div className="space-y-2">
                        <Textarea value={editVideoDesc} onChange={(e) => setEditVideoDesc(e.target.value)} rows={3} />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => saveVideoDesc(v.id)}><Save className="mr-1 h-3 w-3" />Save</Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingVideoId(null)}><X className="h-3 w-3" /></Button>
                        </div>
                      </div>
                    ) : (
                      <p className="line-clamp-3 text-sm text-muted-foreground">{v.description || "No description"}</p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {editingVideoId !== v.id && (
                        <Button size="sm" variant="outline" onClick={() => { setEditingVideoId(v.id); setEditVideoDesc(v.description ?? ""); }}>
                          <Pencil className="mr-1 h-3 w-3" /> Edit
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => removeVideo(v)}>
                        <Trash2 className="mr-1 h-3 w-3" /> Delete
                      </Button>
                    </div>
                  </div>
                  <div className="border-t bg-muted/30 p-4 md:border-l md:border-t-0">
                    <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Language variants</p>
                    <div className="space-y-1.5">
                      {LANGUAGES.map((l) => {
                        const existing = vidSources.find((s) => s.language === l.code);
                        const key = `${v.id}:${l.code}`;
                        const isUploading = langUploading === key;
                        return (
                          <div key={l.code} className="flex items-center justify-between gap-2 rounded-md border bg-background p-2 text-sm">
                            <div className="flex items-center gap-2">
                              {existing ? (
                                <Check className="h-4 w-4 text-green-600" />
                              ) : (
                                <X className="h-4 w-4 text-muted-foreground/50" />
                              )}
                              <span className="font-medium">{l.label}</span>
                              {l.code === "en" && <span className="text-xs text-muted-foreground">(required)</span>}
                              {existing?.file_size != null && (
                                <span className="text-xs text-muted-foreground">· {fmtSize(existing.file_size)}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                ref={(el) => { langFileRefs.current[key] = el; }}
                                type="file"
                                accept="video/mp4,video/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) uploadLang(v, l.code, f);
                                }}
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isUploading}
                                onClick={() => langFileRefs.current[key]?.click()}
                              >
                                {isUploading ? "Uploading…" : existing ? (<><Upload className="mr-1 h-3 w-3" /> Replace</>) : (<><Upload className="mr-1 h-3 w-3" /> Upload</>)}
                              </Button>
                              {existing && l.code !== "en" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() => deleteLang(v, l.code)}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* FAQs */}
      <div className="mt-10 mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold flex items-center gap-2"><HelpCircle className="h-5 w-5" /> FAQs ({faqs.length})</h2>
        <Dialog open={faqOpen} onOpenChange={setFaqOpen}>
          <DialogTrigger asChild>
            <Button onClick={openNewFaq}><Plus className="mr-1 h-4 w-4" /> Add FAQ</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{editingFaqId ? "Edit FAQ" : "Add FAQ"}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Question</Label><Input value={faqQ} onChange={(e) => setFaqQ(e.target.value)} /></div>
              <div><Label>Answer</Label><Textarea value={faqA} onChange={(e) => setFaqA(e.target.value)} rows={5} /></div>
            </div>
            <DialogFooter><Button onClick={saveFaq}><Save className="mr-1 h-4 w-4" /> Save</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {faqs.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">No FAQs yet</Card>
      ) : (
        <div className="space-y-2">
          {faqs.map((f) => (
            <Card key={f.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <h3 className="font-semibold">{f.question}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{f.answer}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="outline" onClick={() => openEditFaq(f)}><Pencil className="h-3 w-3" /></Button>
                  <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => deleteFaq(f.id)}><Trash2 className="h-3 w-3" /></Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Documents */}
      <div className="mt-10 mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold flex items-center gap-2"><FileText className="h-5 w-5" /> Documents ({docs.length})</h2>
        <Dialog open={docOpen} onOpenChange={setDocOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-1 h-4 w-4" /> Upload PDF</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Upload PDF Document</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Title</Label><Input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} /></div>
              <div>
                <Label>PDF file (max 20 MB)</Label>
                <Input ref={docFileRef} type="file" accept="application/pdf,.pdf" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={uploadDoc} disabled={docUploading}>
                {docUploading ? "Uploading…" : <><Upload className="mr-1 h-4 w-4" /> Upload</>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {docs.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">No documents yet</Card>
      ) : (
        <div className="space-y-2">
          {docs.map((d) => (
            <Card key={d.id} className="flex items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <FileText className="h-6 w-6 text-primary/70" />
                <div>
                  <p className="font-medium">{d.title}</p>
                  <p className="text-xs text-muted-foreground">PDF · {fmtSize(d.file_size)}</p>
                </div>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" onClick={() => viewDoc(d)}><Eye className="mr-1 h-3 w-3" /> View</Button>
                <Button size="sm" variant="outline" onClick={() => downloadDoc(d)}><Download className="mr-1 h-3 w-3" /> Download</Button>
                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => deleteDoc(d)}><Trash2 className="h-3 w-3" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Quizzes */}
      <div className="mt-10 mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold flex items-center gap-2"><HelpCircle className="h-5 w-5" /> Quizzes ({quizzes.length})</h2>
        <Dialog open={quizDialogOpen} onOpenChange={setQuizDialogOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-1 h-4 w-4" /> Add Quiz</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New Quiz</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Title</Label><Input value={newQuizTitle} onChange={(e) => setNewQuizTitle(e.target.value)} placeholder="e.g. Module 1 Knowledge Check" /></div>
              <p className="text-xs text-muted-foreground">Defaults: 70% to pass, 2 attempts. You can change these after creating.</p>
            </div>
            <DialogFooter><Button onClick={createQuiz}><Save className="mr-1 h-4 w-4" />Create</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {quizzes.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">No quizzes yet</Card>
      ) : (
        <div className="space-y-2">
          {quizzes.map((q) => (
            <Card key={q.id} className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{q.title}</p>
                <p className="text-xs text-muted-foreground">Pass {q.passing_score}% · {q.max_attempts} attempt{q.max_attempts !== 1 ? "s" : ""}</p>
              </div>
              <div className="flex gap-1">
                <Button asChild size="sm" variant="outline">
                  <Link to="/admin/modules/$id/quizzes/$quizId" params={{ id, quizId: q.id }}>
                    <Pencil className="mr-1 h-3 w-3" />Edit
                  </Link>
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => deleteQuiz(q.id)}><Trash2 className="h-3 w-3" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
