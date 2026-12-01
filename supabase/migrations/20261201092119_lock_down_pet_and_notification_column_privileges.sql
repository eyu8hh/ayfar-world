-- AYFAR WORLD: least-privilege column access for pet profiles and notifications.
-- RLS policies remain the row-level boundary; SQL grants now restrict which
-- columns the authenticated client can mutate. No rows or user data are changed.

REVOKE ALL PRIVILEGES ON TABLE public.ayfar_pets FROM anon, authenticated;
GRANT SELECT ON TABLE public.ayfar_pets TO authenticated;
GRANT INSERT (owner_id, pet_name, species) ON TABLE public.ayfar_pets TO authenticated;
GRANT UPDATE (pet_name, species) ON TABLE public.ayfar_pets TO authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.ayfar_notifications FROM anon, authenticated;
GRANT SELECT ON TABLE public.ayfar_notifications TO authenticated;
GRANT UPDATE (read_at) ON TABLE public.ayfar_notifications TO authenticated;
