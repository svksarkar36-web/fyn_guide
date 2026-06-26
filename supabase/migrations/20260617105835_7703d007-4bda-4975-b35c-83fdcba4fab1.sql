
-- 1. Add explicit INSERT policy to quiz_attempts (defense in depth — submit_quiz_attempt SECURITY DEFINER is the intended path)
CREATE POLICY "Users insert own quiz attempts" ON public.quiz_attempts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins manage quiz attempts" ON public.quiz_attempts
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 2. Harden video_progress manager policy with explicit role check
DROP POLICY IF EXISTS "Managers view progress in managed groups" ON public.video_progress;
CREATE POLICY "Managers view progress in managed groups" ON public.video_progress
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'manager'::app_role) AND manager_can_see_user(auth.uid(), user_id));

-- 3. Replace storage manager policies with EXISTS joins instead of path parsing
DROP POLICY IF EXISTS "Managers manage docs storage" ON storage.objects;
DROP POLICY IF EXISTS "Managers manage videos storage" ON storage.objects;

CREATE POLICY "Managers manage docs storage" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'module-documents'
    AND has_role(auth.uid(), 'manager'::app_role)
    AND EXISTS (
      SELECT 1 FROM public.module_documents d
      WHERE d.storage_path = storage.objects.name
        AND manager_can_access_module(auth.uid(), d.module_id)
    )
  )
  WITH CHECK (
    bucket_id = 'module-documents'
    AND has_role(auth.uid(), 'manager'::app_role)
    AND EXISTS (
      SELECT 1 FROM public.module_documents d
      WHERE d.storage_path = storage.objects.name
        AND manager_can_access_module(auth.uid(), d.module_id)
    )
  );

CREATE POLICY "Managers manage videos storage" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'training-videos'
    AND has_role(auth.uid(), 'manager'::app_role)
    AND EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.storage_path = storage.objects.name
        AND manager_can_access_module(auth.uid(), v.module_id)
    )
  )
  WITH CHECK (
    bucket_id = 'training-videos'
    AND has_role(auth.uid(), 'manager'::app_role)
    AND EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.storage_path = storage.objects.name
        AND manager_can_access_module(auth.uid(), v.module_id)
    )
  );

-- 4. Restrict EXECUTE on SECURITY DEFINER functions to authenticated only (revoke from anon/public)
REVOKE EXECUTE ON FUNCTION public.submit_quiz_attempt(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(uuid, jsonb) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.user_has_module_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_has_module_access(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.manager_can_access_module(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manager_can_access_module(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.manager_can_see_user(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manager_can_see_user(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_manager_of_group(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_manager_of_group(uuid, uuid) TO authenticated;
