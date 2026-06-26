import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { CheckCircle2, XCircle, Award } from "lucide-react";
import { toast } from "sonner";

type QType = "single_choice" | "multi_select" | "true_false" | "short_answer";
type Quiz = { id: string; title: string; description: string | null; passing_score: number; max_attempts: number };
type Question = { id: string; prompt: string; type: QType; points: number; order_index: number; explanation: string | null };
type Option = { id: string; question_id: string; label: string; order_index: number };
type Attempt = { id: string; attempt_number: number; score: number; passed: boolean; results: { questions?: { question_id: string; is_correct: boolean }[] } | null; answers: Record<string, string | string[]> | null };

type SubmitResult = {
  score: number;
  passed: boolean;
  attempt_number: number;
  attempts_remaining: number;
  passing_score: number;
  results: { question_id: string; is_correct: boolean; points: number }[];
};

export function QuizRunner({ quiz, userId, onPassed }: { quiz: Quiz; userId: string; onPassed?: () => void }) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [mode, setMode] = useState<"intro" | "taking" | "results">("intro");

  const load = async () => {
    const [{ data: qs }, { data: at }] = await Promise.all([
      supabase.from("quiz_questions").select("id, prompt, type, points, order_index, explanation").eq("quiz_id", quiz.id).order("order_index"),
      supabase.from("quiz_attempts").select("id, attempt_number, score, passed, results, answers").eq("quiz_id", quiz.id).eq("user_id", userId).order("attempt_number"),
    ]);
    setQuestions((qs ?? []) as Question[]);
    setAttempts((at ?? []) as Attempt[]);
    const ids = (qs ?? []).map((q) => q.id);
    if (ids.length) {
      const { data: opts } = await supabase.from("quiz_options").select("id, question_id, label, order_index").in("question_id", ids).order("order_index");
      setOptions((opts ?? []) as Option[]);
    } else setOptions([]);
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [quiz.id, userId]);

  const bestPassed = attempts.find((a) => a.passed);
  const attemptsUsed = attempts.length;
  const attemptsLeft = quiz.max_attempts - attemptsUsed;

  const startAttempt = () => {
    setAnswers({}); setResult(null); setMode("taking");
  };

  const submit = async () => {
    setSubmitting(true);
    const { data, error } = await supabase.rpc("submit_quiz_attempt", { _quiz_id: quiz.id, _answers: answers as never });
    setSubmitting(false);
    if (error) return toast.error(error.message);
    const res = data as unknown as SubmitResult;
    setResult(res);
    setMode("results");
    if (res.passed) { toast.success(`Passed with ${res.score}%`); onPassed?.(); }
    else toast.error(`Scored ${res.score}% — below ${res.passing_score}%`);
    load();
  };

  if (mode === "results" && result) {
    return (
      <Card className="p-6">
        <div className="mb-4 flex items-center gap-3">
          {result.passed ? <Award className="h-8 w-8 text-green-600" /> : <XCircle className="h-8 w-8 text-destructive" />}
          <div>
            <h3 className="text-xl font-semibold">{result.passed ? "Passed!" : "Not passed"}</h3>
            <p className="text-sm text-muted-foreground">
              Score: {result.score}% (needed {result.passing_score}%) · Attempt {result.attempt_number} of {quiz.max_attempts}
            </p>
          </div>
        </div>
        <div className="space-y-3">
          {questions.map((q, i) => {
            const r = result.results.find((x) => x.question_id === q.id);
            const ua = answers[q.id];
            const qOpts = options.filter((o) => o.question_id === q.id);
            return (
              <div key={q.id} className="rounded-md border p-3">
                <div className="flex items-start gap-2">
                  {r?.is_correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-green-600" /> : <XCircle className="mt-0.5 h-4 w-4 text-destructive" />}
                  <div className="flex-1">
                    <p className="font-medium">Q{i + 1}. {q.prompt}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Your answer: {renderAnswer(q, ua, qOpts)}
                    </p>
                    {q.explanation && <p className="mt-1 text-sm"><span className="font-medium">Explanation: </span>{q.explanation}</p>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex gap-2">
          {!result.passed && result.attempts_remaining > 0 && (
            <Button onClick={startAttempt}>Retake quiz ({result.attempts_remaining} left)</Button>
          )}
          <Button variant="outline" onClick={() => setMode("intro")}>Close</Button>
        </div>
      </Card>
    );
  }

  if (mode === "taking") {
    return (
      <Card className="p-6">
        <h3 className="mb-1 text-xl font-semibold">{quiz.title}</h3>
        <p className="mb-4 text-sm text-muted-foreground">Answer all questions then submit. Pass mark: {quiz.passing_score}%</p>
        <div className="space-y-5">
          {questions.map((q, i) => {
            const qOpts = options.filter((o) => o.question_id === q.id);
            return (
              <div key={q.id} className="space-y-2">
                <p className="font-medium">Q{i + 1}. {q.prompt}</p>
                {q.type === "single_choice" || q.type === "true_false" ? (
                  <div className="space-y-1.5">
                    {qOpts.map((o) => (
                      <label key={o.id} className="flex items-center gap-2 rounded-md border p-2 text-sm hover:bg-accent/50 cursor-pointer">
                        <input type="radio" name={q.id} checked={answers[q.id] === o.id} onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))} />
                        <span>{o.label}</span>
                      </label>
                    ))}
                  </div>
                ) : q.type === "multi_select" ? (
                  <div className="space-y-1.5">
                    {qOpts.map((o) => {
                      const arr = (answers[q.id] as string[] | undefined) ?? [];
                      const checked = arr.includes(o.id);
                      return (
                        <label key={o.id} className="flex items-center gap-2 rounded-md border p-2 text-sm hover:bg-accent/50 cursor-pointer">
                          <Checkbox checked={checked} onCheckedChange={(c) => {
                            setAnswers((a) => {
                              const cur = (a[q.id] as string[] | undefined) ?? [];
                              return { ...a, [q.id]: c ? [...cur, o.id] : cur.filter((x) => x !== o.id) };
                            });
                          }} />
                          <span>{o.label}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <Input
                    value={(answers[q.id] as string | undefined) ?? ""}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                    placeholder="Type your answer"
                  />
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex gap-2">
          <Button onClick={submit} disabled={submitting}>{submitting ? "Submitting…" : "Submit"}</Button>
          <Button variant="ghost" onClick={() => setMode("intro")}>Cancel</Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <h3 className="text-xl font-semibold">{quiz.title}</h3>
      {quiz.description && <p className="mt-1 text-sm text-muted-foreground">{quiz.description}</p>}
      <div className="mt-3 text-sm">
        <p>Pass mark: <span className="font-medium">{quiz.passing_score}%</span></p>
        <p>Attempts used: <span className="font-medium">{attemptsUsed} / {quiz.max_attempts}</span></p>
        {bestPassed && <p className="mt-1 text-green-600">Passed (best score {Math.max(...attempts.filter((a) => a.passed).map((a) => a.score))}%)</p>}
      </div>
      {attempts.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Previous attempts</p>
          {attempts.map((a) => (
            <div key={a.id} className="flex items-center gap-2 text-sm">
              {a.passed ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-destructive" />}
              <span>Attempt {a.attempt_number}: {a.score}%</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4">
        {bestPassed ? (
          <p className="text-sm text-muted-foreground">You've already passed this quiz.</p>
        ) : attemptsLeft > 0 ? (
          <Button onClick={startAttempt}>{attemptsUsed === 0 ? "Start quiz" : `Retake (${attemptsLeft} attempt${attemptsLeft !== 1 ? "s" : ""} left)`}</Button>
        ) : (
          <p className="text-sm text-destructive">No attempts remaining. Contact your manager.</p>
        )}
      </div>
    </Card>
  );
}

function renderAnswer(q: Question, ua: string | string[] | undefined, opts: Option[]): string {
  if (ua === undefined || ua === null || (Array.isArray(ua) && ua.length === 0) || ua === "") return "(no answer)";
  if (q.type === "short_answer") return String(ua);
  if (Array.isArray(ua)) return ua.map((id) => opts.find((o) => o.id === id)?.label ?? id).join(", ");
  return opts.find((o) => o.id === ua)?.label ?? String(ua);
}
