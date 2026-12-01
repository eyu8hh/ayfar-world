-- AYFAR WORLD: enforce per-user mood sharing at the database boundary.
-- The raw mood column is no longer readable through the Data API.
-- A caller-scoped RPC returns the same status shape while masking a partner's
-- mood whenever share_mood is false. Existing write semantics are preserved.

REVOKE ALL PRIVILEGES ON TABLE public.ayfar_routine_status FROM anon, authenticated;

GRANT SELECT (
  user_id,
  role,
  activity_key,
  activity_label,
  category,
  note,
  visibility,
  share_mood,
  duration_minutes,
  started_at,
  expires_at,
  updated_at
) ON TABLE public.ayfar_routine_status TO authenticated;

GRANT INSERT (
  user_id,
  role,
  activity_key,
  activity_label,
  category,
  mood,
  note,
  visibility,
  share_mood,
  duration_minutes,
  started_at,
  expires_at
) ON TABLE public.ayfar_routine_status TO authenticated;

GRANT UPDATE (
  user_id,
  role,
  activity_key,
  activity_label,
  category,
  mood,
  note,
  visibility,
  share_mood,
  duration_minutes,
  started_at,
  expires_at
) ON TABLE public.ayfar_routine_status TO authenticated;

CREATE OR REPLACE FUNCTION public.ayfar_routine_status_for_current_user()
RETURNS TABLE (
  user_id uuid,
  role text,
  activity_key text,
  activity_label text,
  category text,
  mood text,
  note text,
  visibility text,
  share_mood boolean,
  duration_minutes integer,
  started_at timestamptz,
  expires_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, auth
AS $function$
  SELECT
    s.user_id,
    s.role,
    s.activity_key,
    s.activity_label,
    s.category,
    CASE
      WHEN s.user_id = auth.uid() OR s.share_mood IS TRUE THEN s.mood
      ELSE NULL::text
    END AS mood,
    s.note,
    s.visibility,
    s.share_mood,
    s.duration_minutes,
    s.started_at,
    s.expires_at,
    s.updated_at
  FROM public.ayfar_routine_status AS s
  WHERE auth.uid() IS NOT NULL
    AND (
      s.user_id = auth.uid()
      OR (
        s.visibility = 'shared'
        AND public.ayfar_is_routine_partner(s.user_id)
      )
    );
$function$;

REVOKE ALL ON FUNCTION public.ayfar_routine_status_for_current_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ayfar_routine_status_for_current_user() TO authenticated;
