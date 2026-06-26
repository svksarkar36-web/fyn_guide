
-- 1. manager_groups table
CREATE TABLE public.manager_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, group_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.manager_groups TO authenticated;
GRANT ALL ON public.manager_groups TO service_role;
ALTER TABLE public.manager_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage manager_groups" ON public.manager_groups
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Managers view own manager_groups" ON public.manager_groups
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- 2. Helper functions
CREATE OR REPLACE FUNCTION public.is_manager_of_group(_user_id uuid, _group_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.manager_groups WHERE user_id = _user_id AND group_id = _group_id);
$$;

CREATE OR REPLACE FUNCTION public.manager_can_see_user(_user_id uuid, _target_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.manager_groups mg
    JOIN public.user_groups ug ON ug.group_id = mg.group_id
    WHERE mg.user_id = _user_id AND ug.user_id = _target_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.manager_can_access_module(_user_id uuid, _module_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.modules m WHERE m.id = _module_id AND m.created_by = _user_id
  ) OR EXISTS (
    SELECT 1 FROM public.module_assignments ma
    WHERE ma.module_id = _module_id
      AND ma.group_id IS NOT NULL
      AND public.is_manager_of_group(_user_id, ma.group_id)
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_manager_of_group(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_manager_of_group(uuid, uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.manager_can_see_user(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.manager_can_see_user(uuid, uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.manager_can_access_module(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.manager_can_access_module(uuid, uuid) TO authenticated;

-- 3. Extend user_has_module_access to include manager scope
CREATE OR REPLACE FUNCTION public.user_has_module_access(_user_id uuid, _module_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    public.has_role(_user_id, 'admin')
    OR public.manager_can_access_module(_user_id, _module_id)
    OR EXISTS (
      SELECT 1 FROM public.module_assignments ma
      WHERE ma.module_id = _module_id
      AND (
        ma.user_id = _user_id
        OR (ma.group_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.user_groups ug
          WHERE ug.user_id = _user_id AND ug.group_id = ma.group_id
        ))
      )
    )
$$;

-- 4. Trigger to set modules.created_by = auth.uid() if not provided
CREATE OR REPLACE FUNCTION public.set_module_created_by()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.created_by IS NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_module_created_by() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_module_created_by_trg ON public.modules;
CREATE TRIGGER set_module_created_by_trg
  BEFORE INSERT ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.set_module_created_by();

-- 5. Manager policies for content tables
-- modules: manager INSERT (must be self as created_by), UPDATE/DELETE own
CREATE POLICY "Managers insert own modules" ON public.modules
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND created_by = auth.uid());
CREATE POLICY "Managers update own modules" ON public.modules
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND created_by = auth.uid())
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND created_by = auth.uid());
CREATE POLICY "Managers delete own modules" ON public.modules
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND created_by = auth.uid());

-- videos
CREATE POLICY "Managers manage videos in accessible modules" ON public.videos
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND public.manager_can_access_module(auth.uid(), module_id))
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND public.manager_can_access_module(auth.uid(), module_id));

-- video_language_sources
CREATE POLICY "Managers manage video languages in accessible modules" ON public.video_language_sources
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'manager') AND EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = video_id AND public.manager_can_access_module(auth.uid(), v.module_id)
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'manager') AND EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = video_id AND public.manager_can_access_module(auth.uid(), v.module_id)
    )
  );

-- module_documents
CREATE POLICY "Managers manage documents in accessible modules" ON public.module_documents
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND public.manager_can_access_module(auth.uid(), module_id))
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND public.manager_can_access_module(auth.uid(), module_id));

-- module_faqs
CREATE POLICY "Managers manage faqs in accessible modules" ON public.module_faqs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager') AND public.manager_can_access_module(auth.uid(), module_id))
  WITH CHECK (public.has_role(auth.uid(), 'manager') AND public.manager_can_access_module(auth.uid(), module_id));

-- module_assignments
CREATE POLICY "Managers view assignments in their groups" ON public.module_assignments
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'manager') AND (
      (group_id IS NOT NULL AND public.is_manager_of_group(auth.uid(), group_id))
      OR (user_id IS NOT NULL AND public.manager_can_see_user(auth.uid(), user_id))
    )
  );
CREATE POLICY "Managers insert assignments for their groups" ON public.module_assignments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'manager')
    AND public.manager_can_access_module(auth.uid(), module_id)
    AND (
      (group_id IS NOT NULL AND public.is_manager_of_group(auth.uid(), group_id))
      OR (user_id IS NOT NULL AND public.manager_can_see_user(auth.uid(), user_id))
    )
  );
CREATE POLICY "Managers delete assignments for their groups" ON public.module_assignments
  FOR DELETE TO authenticated
  USING (
    public.has_role(auth.uid(), 'manager')
    AND (
      (group_id IS NOT NULL AND public.is_manager_of_group(auth.uid(), group_id))
      OR (user_id IS NOT NULL AND public.manager_can_see_user(auth.uid(), user_id))
    )
  );

-- groups: managers see groups they manage
CREATE POLICY "Managers view managed groups" ON public.groups
  FOR SELECT TO authenticated
  USING (public.is_manager_of_group(auth.uid(), id));

-- user_groups: managers see memberships in their groups
CREATE POLICY "Managers view memberships in managed groups" ON public.user_groups
  FOR SELECT TO authenticated
  USING (public.is_manager_of_group(auth.uid(), group_id));

-- profiles: managers see profiles of users in their groups
CREATE POLICY "Managers view profiles in managed groups" ON public.profiles
  FOR SELECT TO authenticated
  USING (public.manager_can_see_user(auth.uid(), id));

-- user_roles: managers read roles of users in their groups
CREATE POLICY "Managers view roles in managed groups" ON public.user_roles
  FOR SELECT TO authenticated
  USING (public.manager_can_see_user(auth.uid(), user_id));

-- video_progress: managers view progress of users in their groups
CREATE POLICY "Managers view progress in managed groups" ON public.video_progress
  FOR SELECT TO authenticated
  USING (public.manager_can_see_user(auth.uid(), user_id));

-- 6. Storage policies for managers
CREATE POLICY "Managers manage videos storage" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'training-videos'
    AND public.has_role(auth.uid(), 'manager')
    AND public.manager_can_access_module(auth.uid(), NULLIF(split_part(name, '/', 1), '')::uuid)
  )
  WITH CHECK (
    bucket_id = 'training-videos'
    AND public.has_role(auth.uid(), 'manager')
    AND public.manager_can_access_module(auth.uid(), NULLIF(split_part(name, '/', 1), '')::uuid)
  );

CREATE POLICY "Managers manage docs storage" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'module-documents'
    AND public.has_role(auth.uid(), 'manager')
    AND public.manager_can_access_module(auth.uid(), NULLIF(split_part(name, '/', 1), '')::uuid)
  )
  WITH CHECK (
    bucket_id = 'module-documents'
    AND public.has_role(auth.uid(), 'manager')
    AND public.manager_can_access_module(auth.uid(), NULLIF(split_part(name, '/', 1), '')::uuid)
  );
