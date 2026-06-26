
-- ============ ENUMS ============
CREATE TYPE public.app_training_type AS ENUM ('standard','probation_m1','probation_m2','probation_m3','adhoc');
CREATE TYPE public.assignment_status AS ENUM ('active','archived');

-- ============ MODULES: training_type ============
ALTER TABLE public.modules
  ADD COLUMN training_type public.app_training_type NOT NULL DEFAULT 'standard';

-- ============ MODULE_ASSIGNMENTS: attempt + scheduling fields ============
ALTER TABLE public.module_assignments
  ADD COLUMN attempt_number int NOT NULL DEFAULT 1,
  ADD COLUMN attempt_status public.assignment_status NOT NULL DEFAULT 'active',
  ADD COLUMN deadline date,
  ADD COLUMN notified_at timestamptz,
  ADD COLUMN probation_month int CHECK (probation_month IN (1,2,3)),
  ADD COLUMN probation_start_date date,
  ADD COLUMN unlock_date date,
  ADD COLUMN training_type public.app_training_type NOT NULL DEFAULT 'standard';

-- One active row per (user_id, module_id) when assigned directly to a user
CREATE UNIQUE INDEX module_assignments_active_user_unique
  ON public.module_assignments (user_id, module_id)
  WHERE user_id IS NOT NULL AND attempt_status = 'active';

CREATE INDEX module_assignments_user_idx ON public.module_assignments (user_id);
CREATE INDEX module_assignments_module_idx ON public.module_assignments (module_id);

-- ============ ASSIGNMENT_SUBMISSIONS ============
CREATE TABLE public.assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id uuid NOT NULL REFERENCES public.module_assignments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  attempt_number int NOT NULL DEFAULT 1,
  file_url text NOT NULL,
  file_name text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed boolean NOT NULL DEFAULT false,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_submissions TO authenticated;
GRANT ALL ON public.assignment_submissions TO service_role;

ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own submissions" ON public.assignment_submissions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()
         OR public.has_role(auth.uid(), 'admin')
         OR (public.has_role(auth.uid(), 'manager') AND public.manager_can_see_user(auth.uid(), user_id)));

CREATE POLICY "Users insert own submissions" ON public.assignment_submissions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users update own submissions" ON public.assignment_submissions
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins/managers review submissions" ON public.assignment_submissions
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')
         OR (public.has_role(auth.uid(), 'manager') AND public.manager_can_see_user(auth.uid(), user_id)))
  WITH CHECK (public.has_role(auth.uid(), 'admin')
         OR (public.has_role(auth.uid(), 'manager') AND public.manager_can_see_user(auth.uid(), user_id)));

CREATE POLICY "Admins delete submissions" ON public.assignment_submissions
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER set_assignment_submissions_updated_at
  BEFORE UPDATE ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX assignment_submissions_enrollment_idx ON public.assignment_submissions (enrollment_id, attempt_number);
CREATE INDEX assignment_submissions_user_idx ON public.assignment_submissions (user_id);

-- ============ PROBATION_TRACKS ============
CREATE TABLE public.probation_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  probation_start_date date NOT NULL DEFAULT CURRENT_DATE,
  current_month int NOT NULL DEFAULT 1 CHECK (current_month IN (1,2,3)),
  month1_module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE RESTRICT,
  month2_module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE RESTRICT,
  month3_module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE RESTRICT,
  month1_completed_at timestamptz,
  month2_completed_at timestamptz,
  month3_completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.probation_tracks TO authenticated;
GRANT ALL ON public.probation_tracks TO service_role;

ALTER TABLE public.probation_tracks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own probation" ON public.probation_tracks
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()
         OR public.has_role(auth.uid(), 'admin')
         OR (public.has_role(auth.uid(), 'manager') AND public.manager_can_see_user(auth.uid(), user_id)));

CREATE POLICY "Admins/managers insert probation" ON public.probation_tracks
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin')
              OR (public.has_role(auth.uid(), 'manager') AND public.manager_can_see_user(auth.uid(), user_id)));

CREATE POLICY "Admins/managers update probation" ON public.probation_tracks
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')
         OR (public.has_role(auth.uid(), 'manager') AND public.manager_can_see_user(auth.uid(), user_id)))
  WITH CHECK (public.has_role(auth.uid(), 'admin')
              OR (public.has_role(auth.uid(), 'manager') AND public.manager_can_see_user(auth.uid(), user_id)));

CREATE POLICY "Admins delete probation" ON public.probation_tracks
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER set_probation_tracks_updated_at
  BEFORE UPDATE ON public.probation_tracks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ HELPER: is_assignment_unlocked ============
CREATE OR REPLACE FUNCTION public.assignment_unlocked(_assignment_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT unlock_date IS NULL OR unlock_date <= CURRENT_DATE
     FROM public.module_assignments WHERE id = _assignment_id),
    false
  );
$$;

-- ============ UPDATE user_has_module_access to honour unlock_date ============
CREATE OR REPLACE FUNCTION public.user_has_module_access(_user_id uuid, _module_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    public.has_role(_user_id, 'admin')
    OR public.manager_can_access_module(_user_id, _module_id)
    OR EXISTS (
      SELECT 1 FROM public.module_assignments ma
      WHERE ma.module_id = _module_id
        AND ma.attempt_status = 'active'
        AND (ma.unlock_date IS NULL OR ma.unlock_date <= CURRENT_DATE)
        AND (
          ma.user_id = _user_id
          OR (ma.group_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.user_groups ug
            WHERE ug.user_id = _user_id AND ug.group_id = ma.group_id
          ))
        )
    )
$$;

-- ============ PROBATION MONTH COMPLETION ============
-- Mark month N complete when both quiz passed AND a submission exists
CREATE OR REPLACE FUNCTION public.evaluate_probation_completion(_user_id uuid, _module_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_track public.probation_tracks;
  v_month int;
  v_passed boolean;
  v_submitted boolean;
  v_enrollment uuid;
  v_attempt int;
BEGIN
  SELECT * INTO v_track FROM public.probation_tracks WHERE user_id = _user_id;
  IF v_track IS NULL THEN RETURN; END IF;

  IF v_track.month1_module_id = _module_id THEN v_month := 1;
  ELSIF v_track.month2_module_id = _module_id THEN v_month := 2;
  ELSIF v_track.month3_module_id = _module_id THEN v_month := 3;
  ELSE RETURN;
  END IF;

  -- Active enrollment for this user+module
  SELECT id, attempt_number INTO v_enrollment, v_attempt
  FROM public.module_assignments
  WHERE user_id = _user_id AND module_id = _module_id AND attempt_status = 'active'
  LIMIT 1;
  IF v_enrollment IS NULL THEN RETURN; END IF;

  -- Any quiz passed for this module by this user?
  SELECT EXISTS(
    SELECT 1 FROM public.quiz_attempts qa
    JOIN public.module_quizzes mq ON mq.id = qa.quiz_id
    WHERE qa.user_id = _user_id AND mq.module_id = _module_id AND qa.passed = true
  ) INTO v_passed;

  -- Submission exists for this attempt
  SELECT EXISTS(
    SELECT 1 FROM public.assignment_submissions
    WHERE enrollment_id = v_enrollment AND attempt_number = v_attempt
  ) INTO v_submitted;

  IF v_passed AND v_submitted THEN
    IF v_month = 1 AND v_track.month1_completed_at IS NULL THEN
      UPDATE public.probation_tracks
        SET month1_completed_at = now(),
            current_month = GREATEST(current_month, 2)
        WHERE id = v_track.id;
    ELSIF v_month = 2 AND v_track.month2_completed_at IS NULL THEN
      UPDATE public.probation_tracks
        SET month2_completed_at = now(),
            current_month = GREATEST(current_month, 3)
        WHERE id = v_track.id;
    ELSIF v_month = 3 AND v_track.month3_completed_at IS NULL THEN
      UPDATE public.probation_tracks
        SET month3_completed_at = now()
        WHERE id = v_track.id;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_assignment_submission_progress()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.evaluate_probation_completion(NEW.user_id, NEW.module_id);
  RETURN NEW;
END; $$;

CREATE TRIGGER assignment_submission_progress_trg
  AFTER INSERT ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.trg_assignment_submission_progress();

CREATE OR REPLACE FUNCTION public.trg_quiz_attempt_probation_progress()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_module uuid;
BEGIN
  IF NEW.passed = true THEN
    SELECT module_id INTO v_module FROM public.module_quizzes WHERE id = NEW.quiz_id;
    IF v_module IS NOT NULL THEN
      PERFORM public.evaluate_probation_completion(NEW.user_id, v_module);
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER quiz_attempt_probation_progress_trg
  AFTER INSERT ON public.quiz_attempts
  FOR EACH ROW EXECUTE FUNCTION public.trg_quiz_attempt_probation_progress();

-- ============ STORAGE: assignment-submissions bucket RLS ============
-- Bucket itself created via storage tool. Policies on storage.objects:
CREATE POLICY "Users upload own assignment files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'assignment-submissions' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users read own assignment files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'assignment-submissions'
         AND ((storage.foldername(name))[1] = auth.uid()::text
              OR public.has_role(auth.uid(), 'admin')
              OR (public.has_role(auth.uid(), 'manager')
                  AND public.manager_can_see_user(auth.uid(), ((storage.foldername(name))[1])::uuid))));

CREATE POLICY "Users update own assignment files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'assignment-submissions' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'assignment-submissions' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users delete own assignment files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'assignment-submissions'
         AND ((storage.foldername(name))[1] = auth.uid()::text
              OR public.has_role(auth.uid(), 'admin')));
