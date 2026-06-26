
-- 1. Attach missing triggers
DROP TRIGGER IF EXISTS set_module_created_by_trg ON public.modules;
CREATE TRIGGER set_module_created_by_trg
  BEFORE INSERT ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.set_module_created_by();

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Backfill modules.created_by to the first admin
UPDATE public.modules m
SET created_by = (
  SELECT ur.user_id FROM public.user_roles ur
  WHERE ur.role = 'admin'
  ORDER BY ur.user_id LIMIT 1
)
WHERE m.created_by IS NULL;

-- 3. Backfill profiles for any auth.users missing one
INSERT INTO public.profiles (id, email, full_name)
SELECT u.id, u.email, COALESCE(u.raw_user_meta_data->>'full_name', u.email)
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL;

-- 4. Backfill default user_roles for any auth.users missing a role
INSERT INTO public.user_roles (user_id, role)
SELECT u.id,
  CASE WHEN u.email = 'admin@fynmobility.com' THEN 'admin'::app_role ELSE 'user'::app_role END
FROM auth.users u
LEFT JOIN public.user_roles ur ON ur.user_id = u.id
WHERE ur.user_id IS NULL;
