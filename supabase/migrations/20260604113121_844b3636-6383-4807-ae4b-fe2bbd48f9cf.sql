
REVOKE EXECUTE ON FUNCTION public.is_manager_of_group(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.manager_can_see_user(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.manager_can_access_module(uuid, uuid) FROM anon;
