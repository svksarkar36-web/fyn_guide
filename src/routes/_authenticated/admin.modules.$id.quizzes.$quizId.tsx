import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Plus, Save, Trash2, Pencil, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/modules/$id/quizzes/$quizId")({
  component: QuizEditor,
});

type QType = "single_choice" | "multi_select" | "true_false" | "short_answer";

type Quiz = { id: string; title: string; description: string | null; passing_score: number; max_attempts: number };
type Question = { id: string; prompt: string; type: QType; points: number; order_index: number; explanation: string | null };
type Option = { id: string; question_id: string; label: string; is_correct: boolean; order_index: number };
type ShortAns = { id: string; question_id: string; accepted_answer: string };

function QuizEditor() {
  const { id: moduleId, quizId } = Route.useParams();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [shortAnswers, setShortAnswers] = useState<ShortAns[]>([]);
  const [editingMeta, setEditingMeta] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [pass, setPass] = useState(70);
  const [maxAtt, setMaxAtt] = useState(2);

  const load = async () => {
    const { data: q } = await supabase.from("module_quizzes").select("id, title, description, passing_score, max_attempts").eq("id", quizId).single();
    if (q) { setQuiz(q); setTitle(q.title); setDesc(q.description ?? ""); setPass(q.passing_score); setMaxAtt(q.max_attempts); }
    const { data: qs } = await supabase.from("quiz_questions").select("*").eq("quiz_id", quizId).order("order_index");
    setQuestions((qs ?? []) as Question[]);
    const ids = (qs ?? []).map((x) => x.id);
    if (ids.length) {
      const [{ data: opts }, { data: sa }] = await Promise.all([
        supabase.from("quiz_options").select("*").in("question_id", ids).order("order_index"),
        supabase.from("quiz_short_answers").select("*").in("question_id", ids),
      ]);
      setOptions((opts ?? []) as Option[]);
      setShortAnswers((sa ?? []) as ShortAns[]);
    } else { setOptions([]); setShortAnswers([]); }
  };
  useEffect(() => { load(); }, [quizId]);

  const saveMeta = async () => {
    if (!title.trim()) return toast.error("Title required");
    if (pass < 0 || pass > 100) return toast.error("Passing score must be 0-100");
    if (maxAtt < 1) return toast.error("Max attempts must be at least 1");
    const { error } = await supabase.from("module_quizzes").update({
      title: title.trim(), description: desc.trim() || null, passing_score: pass, max_attempts: maxAtt,
    }).eq("id", quizId);
    if (error) return toast.error(error.message);
    toast.success("Saved"); setEditingMeta(false); load();
  };

  const addQuestion = async (type: QType) => {
    const { error } = await supabase.from("quiz_questions").insert({
      quiz_id: quizId, prompt: "New question", type, points: 1, order_index: questions.length,
    });
    if (error) return toast.error(error.message);
    load();
  };

  const updateQuestion = async (q: Question, patch: Partial<Question>) => {
    const { error } = await supabase.from("quiz_questions").update(patch).eq("id", q.id);
    if (error) return toast.error(error.message);
    load();
  };

  const deleteQuestion = async (qid: string) => {
    if (!confirm("Delete this question?")) return;
    const { error } = await supabase.from("quiz_questions").delete().eq("id", qid);
    if (error) return toast.error(error.message);
    load();
  };

  const addOption = async (qid: string) => {
    const count = options.filter((o) => o.question_id === qid).length;
    const { error } = await supabase.from("quiz_options").insert({ question_id: qid, label: "Option", is_correct: false, order_index: count });
    if (error) return toast.error(error.message);
    load();
  };

  const updateOption = async (oid: string, patch: Partial<Option>) => {
    const { error } = await supabase.from("quiz_options").update(patch).eq("id", oid);
    if (error) return toast.error(error.message);
    load();
  };

  const setSingleCorrect = async (qid: string, oid: string) => {
    const opts = options.filter((o) => o.question_id === qid);
    await Promise.all(opts.map((o) => supabase.from("quiz_options").update({ is_correct: o.id === oid }).eq("id", o.id)));
    load();
  };

  const deleteOption = async (oid: string) => {
    const { error } = await supabase.from("quiz_options").delete().eq("id", oid);
    if (error) return toast.error(error.message);
    load();
  };

  const ensureTrueFalse = async (qid: string) => {
    const opts = options.filter((o) => o.question_id === qid);
    if (opts.length === 0) {
      await supabase.from("quiz_options").insert([
        { question_id: qid, label: "True", is_correct: true, order_index: 0 },
        { question_id: qid, label: "False", is_correct: false, order_index: 1 },
      ]);
      load();
    }
  };

  useEffect(() => {
    // Seed T/F options when a true_false question has none
    questions.filter((q) => q.type === "true_false").forEach((q) => {
      if (options.filter((o) => o.question_id === q.id).length === 0) ensureTrueFalse(q.id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions, options]);

  const addShortAnswer = async (qid: string, val: string) => {
    if (!val.trim()) return;
    const { error } = await supabase.from("quiz_short_answers").insert({ question_id: qid, accepted_answer: val.trim() });
    if (error) return toast.error(error.message);
    load();
  };
  const deleteShortAnswer = async (sid: string) => {
    const { error } = await supabase.from("quiz_short_answers").delete().eq("id", sid);
    if (error) return toast.error(error.message);
    load();
  };

  if (!quiz) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div>
      <Link to="/admin/modules/$id" params={{ id: moduleId }} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to module
      </Link>

      <Card className="mb-6 p-5">
        {editingMeta ? (
          <div className="space-y-3">
            <div><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div><Label>Description</Label><Textarea value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Passing score (%)</Label><Input type="number" min={0} max={100} value={pass} onChange={(e) => setPass(parseInt(e.target.value) || 0)} /></div>
              <div><Label>Max attempts</Label><Input type="number" min={1} value={maxAtt} onChange={(e) => setMaxAtt(parseInt(e.target.value) || 1)} /></div>
            </div>
            <div className="flex gap-2">
              <Button onClick={saveMeta}><Save className="mr-1 h-4 w-4" />Save</Button>
              <Button variant="ghost" onClick={() => setEditingMeta(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">{quiz.title}</h1>
              {quiz.description && <p className="text-muted-foreground">{quiz.description}</p>}
              <p className="mt-2 text-sm text-muted-foreground">Passing score: {quiz.passing_score}% · Max attempts: {quiz.max_attempts}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditingMeta(true)}><Pencil className="mr-1 h-4 w-4" />Edit</Button>
          </div>
        )}
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Questions ({questions.length})</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => addQuestion("single_choice")}><Plus className="mr-1 h-3 w-3" />Single choice</Button>
          <Button size="sm" variant="outline" onClick={() => addQuestion("multi_select")}><Plus className="mr-1 h-3 w-3" />Multi-select</Button>
          <Button size="sm" variant="outline" onClick={() => addQuestion("true_false")}><Plus className="mr-1 h-3 w-3" />True / False</Button>
          <Button size="sm" variant="outline" onClick={() => addQuestion("short_answer")}><Plus className="mr-1 h-3 w-3" />Short answer</Button>
        </div>
      </div>

      {questions.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">No questions yet</Card>
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <QuestionEditor
              key={q.id}
              index={idx}
              question={q}
              options={options.filter((o) => o.question_id === q.id)}
              shortAnswers={shortAnswers.filter((s) => s.question_id === q.id)}
              onUpdate={(patch) => updateQuestion(q, patch)}
              onDelete={() => deleteQuestion(q.id)}
              onAddOption={() => addOption(q.id)}
              onUpdateOption={updateOption}
              onSetSingleCorrect={(oid) => setSingleCorrect(q.id, oid)}
              onDeleteOption={deleteOption}
              onAddShort={(v) => addShortAnswer(q.id, v)}
              onDeleteShort={deleteShortAnswer}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function QuestionEditor(props: {
  index: number;
  question: Question;
  options: Option[];
  shortAnswers: ShortAns[];
  onUpdate: (patch: Partial<Question>) => void;
  onDelete: () => void;
  onAddOption: () => void;
  onUpdateOption: (oid: string, patch: Partial<Option>) => void;
  onSetSingleCorrect: (oid: string) => void;
  onDeleteOption: (oid: string) => void;
  onAddShort: (v: string) => void;
  onDeleteShort: (sid: string) => void;
}) {
  const { question: q, options, shortAnswers } = props;
  const [prompt, setPrompt] = useState(q.prompt);
  const [explanation, setExplanation] = useState(q.explanation ?? "");
  const [points, setPoints] = useState(q.points);
  const [newShort, setNewShort] = useState("");

  useEffect(() => { setPrompt(q.prompt); setExplanation(q.explanation ?? ""); setPoints(q.points); }, [q.id, q.prompt, q.explanation, q.points]);

  const savePrompt = () => { if (prompt !== q.prompt) props.onUpdate({ prompt }); };
  const saveExplanation = () => { if ((explanation || null) !== q.explanation) props.onUpdate({ explanation: explanation.trim() || null }); };
  const savePoints = () => { if (points !== q.points) props.onUpdate({ points }); };

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-start gap-3">
        <span className="mt-2 text-sm font-semibold text-muted-foreground">Q{props.index + 1}</span>
        <div className="flex-1 space-y-2">
          <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} onBlur={savePrompt} rows={2} placeholder="Question prompt" />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs">{labelFor(q.type)}</span>
            <div className="flex items-center gap-1">
              <Label className="text-xs">Points</Label>
              <Input type="number" min={1} value={points} onChange={(e) => setPoints(parseInt(e.target.value) || 1)} onBlur={savePoints} className="h-7 w-16" />
            </div>
          </div>
        </div>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={props.onDelete}><Trash2 className="h-3 w-3" /></Button>
      </div>

      {(q.type === "single_choice" || q.type === "multi_select" || q.type === "true_false") && (
        <div className="space-y-2 pl-9">
          {options.map((o) => (
            <div key={o.id} className="flex items-center gap-2">
              {q.type === "single_choice" || q.type === "true_false" ? (
                <input
                  type="radio"
                  name={`correct-${q.id}`}
                  checked={o.is_correct}
                  onChange={() => props.onSetSingleCorrect(o.id)}
                  className="h-4 w-4"
                />
              ) : (
                <Checkbox checked={o.is_correct} onCheckedChange={(c) => props.onUpdateOption(o.id, { is_correct: !!c })} />
              )}
              <Input
                defaultValue={o.label}
                onBlur={(e) => { if (e.target.value !== o.label) props.onUpdateOption(o.id, { label: e.target.value }); }}
                className="flex-1"
                disabled={q.type === "true_false"}
              />
              {q.type !== "true_false" && (
                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => props.onDeleteOption(o.id)}><X className="h-3 w-3" /></Button>
              )}
            </div>
          ))}
          {q.type !== "true_false" && (
            <Button size="sm" variant="outline" onClick={props.onAddOption}><Plus className="mr-1 h-3 w-3" />Add option</Button>
          )}
        </div>
      )}

      {q.type === "short_answer" && (
        <div className="space-y-2 pl-9">
          <Label className="text-xs">Accepted answers (case-insensitive, exact match after trim)</Label>
          {shortAnswers.map((s) => (
            <div key={s.id} className="flex items-center gap-2">
              <Input value={s.accepted_answer} disabled className="flex-1" />
              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => props.onDeleteShort(s.id)}><X className="h-3 w-3" /></Button>
            </div>
          ))}
          <div className="flex gap-2">
            <Input value={newShort} onChange={(e) => setNewShort(e.target.value)} placeholder="Add accepted answer" />
            <Button size="sm" onClick={() => { props.onAddShort(newShort); setNewShort(""); }}><Plus className="h-3 w-3" /></Button>
          </div>
        </div>
      )}

      <div className="mt-3 pl-9">
        <Label className="text-xs">Explanation (shown after submission, optional)</Label>
        <Textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} onBlur={saveExplanation} rows={2} />
      </div>
    </Card>
  );
}

function labelFor(t: QType) {
  return t === "single_choice" ? "Single choice"
    : t === "multi_select" ? "Multi-select"
    : t === "true_false" ? "True / False"
    : "Short answer";
}
