
-- Quiz feature: 5 tables + enum + RLS

CREATE TYPE public.quiz_question_type AS ENUM ('single_choice', 'multi_select', 'true_false', 'short_answer');

-- 1. module_quizzes
CREATE TABLE public.module_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  passing_score int NOT NULL DEFAULT 70,
  max_attempts int NOT NULL DEFAULT 2,
  order_index int NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.module_quizzes TO authenticated;
GRANT ALL ON public.module_quizzes TO service_role;
ALTER TABLE public.module_quizzes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "quizzes select for users with module access" ON public.module_quizzes
  FOR SELECT TO authenticated
  USING (public.user_has_module_access(auth.uid(), module_id));

CREATE POLICY "quizzes admin manage" ON public.module_quizzes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "quizzes manager manage" ON public.module_quizzes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND public.manager_can_access_module(auth.uid(), module_id))
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND public.manager_can_access_module(auth.uid(), module_id));

CREATE TRIGGER set_module_quizzes_updated_at BEFORE UPDATE ON public.module_quizzes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. quiz_questions
CREATE TABLE public.quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.module_quizzes(id) ON DELETE CASCADE,
  prompt text NOT NULL,
  type public.quiz_question_type NOT NULL,
  points int NOT NULL DEFAULT 1,
  order_index int NOT NULL DEFAULT 0,
  explanation text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_questions TO authenticated;
GRANT ALL ON public.quiz_questions TO service_role;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "questions select via quiz" ON public.quiz_questions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.module_quizzes q
    WHERE q.id = quiz_id AND public.user_has_module_access(auth.uid(), q.module_id)
  ));

CREATE POLICY "questions admin manage" ON public.quiz_questions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "questions manager manage" ON public.quiz_questions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND EXISTS (
    SELECT 1 FROM public.module_quizzes q
    WHERE q.id = quiz_id AND public.manager_can_access_module(auth.uid(), q.module_id)
  ))
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND EXISTS (
    SELECT 1 FROM public.module_quizzes q
    WHERE q.id = quiz_id AND public.manager_can_access_module(auth.uid(), q.module_id)
  ));

CREATE TRIGGER set_quiz_questions_updated_at BEFORE UPDATE ON public.quiz_questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. quiz_options
CREATE TABLE public.quiz_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  label text NOT NULL,
  is_correct boolean NOT NULL DEFAULT false,
  order_index int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_options TO authenticated;
GRANT ALL ON public.quiz_options TO service_role;
ALTER TABLE public.quiz_options ENABLE ROW LEVEL SECURITY;

CREATE POLICY "options select via question" ON public.quiz_options
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.quiz_questions qq
    JOIN public.module_quizzes q ON q.id = qq.quiz_id
    WHERE qq.id = question_id AND public.user_has_module_access(auth.uid(), q.module_id)
  ));

CREATE POLICY "options admin manage" ON public.quiz_options
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "options manager manage" ON public.quiz_options
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND EXISTS (
    SELECT 1 FROM public.quiz_questions qq
    JOIN public.module_quizzes q ON q.id = qq.quiz_id
    WHERE qq.id = question_id AND public.manager_can_access_module(auth.uid(), q.module_id)
  ))
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND EXISTS (
    SELECT 1 FROM public.quiz_questions qq
    JOIN public.module_quizzes q ON q.id = qq.quiz_id
    WHERE qq.id = question_id AND public.manager_can_access_module(auth.uid(), q.module_id)
  ));

-- 4. quiz_short_answers (accepted answers for short_answer questions)
CREATE TABLE public.quiz_short_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  accepted_answer text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_short_answers TO authenticated;
GRANT ALL ON public.quiz_short_answers TO service_role;
ALTER TABLE public.quiz_short_answers ENABLE ROW LEVEL SECURITY;

-- Only authors/admins/managers see accepted answers; learners do NOT see them via SELECT.
-- Grading happens in a SECURITY DEFINER server fn.
CREATE POLICY "short answers admin manage" ON public.quiz_short_answers
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "short answers manager manage" ON public.quiz_short_answers
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND EXISTS (
    SELECT 1 FROM public.quiz_questions qq
    JOIN public.module_quizzes q ON q.id = qq.quiz_id
    WHERE qq.id = question_id AND public.manager_can_access_module(auth.uid(), q.module_id)
  ))
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND EXISTS (
    SELECT 1 FROM public.quiz_questions qq
    JOIN public.module_quizzes q ON q.id = qq.quiz_id
    WHERE qq.id = question_id AND public.manager_can_access_module(auth.uid(), q.module_id)
  ));

-- 5. quiz_attempts
CREATE TABLE public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.module_quizzes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  attempt_number int NOT NULL,
  score numeric(5,2) NOT NULL,
  passed boolean NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  results jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quiz_id, user_id, attempt_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_attempts TO authenticated;
GRANT ALL ON public.quiz_attempts TO service_role;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "attempts user sees own" ON public.quiz_attempts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "attempts admin sees all" ON public.quiz_attempts
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "attempts manager sees group members" ON public.quiz_attempts
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND public.manager_can_see_user(auth.uid(), user_id));

-- Inserts happen via SECURITY DEFINER server fn; block direct inserts/updates from learners
-- but allow service_role (default). No INSERT policy = no inserts via Data API.

-- Trigger to stamp created_by on quizzes
CREATE OR REPLACE FUNCTION public.set_quiz_created_by()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.created_by IS NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_module_quizzes_created_by BEFORE INSERT ON public.module_quizzes
  FOR EACH ROW EXECUTE FUNCTION public.set_quiz_created_by();

-- Grading function: scores an attempt server-side and inserts the row.
-- Enforces max_attempts and user_has_module_access.
CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(_quiz_id uuid, _answers jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_quiz public.module_quizzes;
  v_attempts int;
  v_total_points int := 0;
  v_earned_points numeric := 0;
  v_question record;
  v_user_ans jsonb;
  v_correct_ids uuid[];
  v_chosen_ids uuid[];
  v_short text;
  v_is_correct boolean;
  v_question_results jsonb := '[]'::jsonb;
  v_score numeric;
  v_passed boolean;
  v_attempt_no int;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO v_quiz FROM public.module_quizzes WHERE id = _quiz_id;
  IF v_quiz IS NULL THEN RAISE EXCEPTION 'Quiz not found'; END IF;

  IF NOT public.user_has_module_access(v_user, v_quiz.module_id) THEN
    RAISE EXCEPTION 'No access to this module';
  END IF;

  SELECT COUNT(*) INTO v_attempts FROM public.quiz_attempts WHERE quiz_id = _quiz_id AND user_id = v_user;
  IF v_attempts >= v_quiz.max_attempts THEN
    RAISE EXCEPTION 'No attempts remaining';
  END IF;
  v_attempt_no := v_attempts + 1;

  FOR v_question IN
    SELECT id, type, points FROM public.quiz_questions WHERE quiz_id = _quiz_id ORDER BY order_index
  LOOP
    v_total_points := v_total_points + v_question.points;
    v_user_ans := _answers -> v_question.id::text;
    v_is_correct := false;

    IF v_question.type IN ('single_choice', 'true_false') THEN
      SELECT array_agg(id) INTO v_correct_ids FROM public.quiz_options
        WHERE question_id = v_question.id AND is_correct = true;
      IF v_user_ans IS NOT NULL AND jsonb_typeof(v_user_ans) = 'string' THEN
        IF (v_user_ans #>> '{}')::uuid = ANY(v_correct_ids) AND array_length(v_correct_ids, 1) = 1 THEN
          v_is_correct := true;
        END IF;
      END IF;
    ELSIF v_question.type = 'multi_select' THEN
      SELECT array_agg(id ORDER BY id) INTO v_correct_ids FROM public.quiz_options
        WHERE question_id = v_question.id AND is_correct = true;
      IF v_user_ans IS NOT NULL AND jsonb_typeof(v_user_ans) = 'array' THEN
        SELECT array_agg((x)::uuid ORDER BY (x)::uuid) INTO v_chosen_ids
          FROM jsonb_array_elements_text(v_user_ans) x;
        IF v_chosen_ids = v_correct_ids THEN v_is_correct := true; END IF;
      END IF;
    ELSIF v_question.type = 'short_answer' THEN
      IF v_user_ans IS NOT NULL AND jsonb_typeof(v_user_ans) = 'string' THEN
        v_short := lower(btrim(v_user_ans #>> '{}'));
        SELECT EXISTS (
          SELECT 1 FROM public.quiz_short_answers
          WHERE question_id = v_question.id AND lower(btrim(accepted_answer)) = v_short
        ) INTO v_is_correct;
      END IF;
    END IF;

    IF v_is_correct THEN
      v_earned_points := v_earned_points + v_question.points;
    END IF;

    v_question_results := v_question_results || jsonb_build_object(
      'question_id', v_question.id,
      'is_correct', v_is_correct,
      'points', v_question.points
    );
  END LOOP;

  IF v_total_points = 0 THEN
    v_score := 0;
  ELSE
    v_score := ROUND((v_earned_points / v_total_points) * 100, 2);
  END IF;
  v_passed := v_score >= v_quiz.passing_score;

  INSERT INTO public.quiz_attempts(quiz_id, user_id, attempt_number, score, passed, answers, results)
  VALUES (_quiz_id, v_user, v_attempt_no, v_score, v_passed, _answers, jsonb_build_object('questions', v_question_results));

  RETURN jsonb_build_object(
    'score', v_score,
    'passed', v_passed,
    'attempt_number', v_attempt_no,
    'attempts_remaining', v_quiz.max_attempts - v_attempt_no,
    'passing_score', v_quiz.passing_score,
    'results', v_question_results
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(uuid, jsonb) TO authenticated;
