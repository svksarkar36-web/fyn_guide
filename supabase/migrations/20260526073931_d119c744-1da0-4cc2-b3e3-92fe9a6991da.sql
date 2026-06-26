
-- 1. Tighten training-videos storage read policy to check module access
DROP POLICY IF EXISTS "Authenticated read training videos" ON storage.objects;

CREATE POLICY "Users read training-videos for accessible modules"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'training-videos'
  AND EXISTS (
    SELECT 1 FROM public.videos v
    WHERE v.storage_path = storage.objects.name
      AND public.user_has_module_access(auth.uid(), v.module_id)
  )
);

-- 2. Restrict groups SELECT to members + admins
DROP POLICY IF EXISTS "Authenticated view groups" ON public.groups;

CREATE POLICY "Users view their groups"
ON public.groups
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.user_groups ug
    WHERE ug.user_id = auth.uid() AND ug.group_id = groups.id
  )
);

-- 3. Revoke EXECUTE on trigger-only SECURITY DEFINER functions from signed-in users
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
