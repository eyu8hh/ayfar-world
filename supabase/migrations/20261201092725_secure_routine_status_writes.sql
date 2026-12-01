-- AYFAR WORLD: route routine-status writes through a validated server-side RPC.
-- This avoids granting raw table SELECT (which would expose the mood column)
-- merely to support PostgREST upsert conflict handling.

REVOKE ALL PRIVILEGES ON TABLE public.ayfar_routine_status FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.ayfar_save_routine_status(
  p_activity_key text,
  p_activity_label text,
  p_category text,
  p_mood text,
  p_note text,
  p_visibility text,
  p_share_mood boolean,
  p_duration_minutes integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, auth
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role text;
  v_now timestamptz := now();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING errcode = '42501';
  END IF;

  SELECT lower(p.role)
    INTO v_role
    FROM public.profiles AS p
   WHERE p.id = v_user_id;

  IF v_role NOT IN ('ayoub', 'farahati') THEN
    RAISE EXCEPTION 'unsupported account role' USING errcode = '42501';
  END IF;

  IF p_activity_key IS NULL OR char_length(p_activity_key) NOT BETWEEN 1 AND 80
     OR p_activity_label IS NULL OR char_length(p_activity_label) NOT BETWEEN 1 AND 100
     OR p_category IS NULL OR char_length(p_category) NOT BETWEEN 1 AND 40
     OR p_mood IS NULL OR char_length(p_mood) NOT BETWEEN 1 AND 40
     OR char_length(coalesce(p_note, '')) > 160
     OR p_visibility NOT IN ('shared', 'private')
     OR p_share_mood IS NULL
     OR p_duration_minutes NOT IN (0, 15, 30, 60, 120, 240, 480) THEN
    RAISE EXCEPTION 'invalid routine status payload' USING errcode = '22023';
  END IF;

  INSERT INTO public.ayfar_routine_status (
    user_id, role, activity_key, activity_label, category, mood, note,
    visibility, share_mood, duration_minutes, started_at, expires_at, updated_at
  )
  VALUES (
    v_user_id,
    v_role,
    p_activity_key,
    p_activity_label,
    p_category,
    p_mood,
    coalesce(p_note, ''),
    p_visibility,
    p_share_mood,
    p_duration_minutes,
    v_now,
    CASE WHEN p_duration_minutes = 0
      THEN NULL
      ELSE v_now + make_interval(mins => p_duration_minutes)
    END,
    v_now
  )
  ON CONFLICT (user_id) DO UPDATE SET
    role = EXCLUDED.role,
    activity_key = EXCLUDED.activity_key,
    activity_label = EXCLUDED.activity_label,
    category = EXCLUDED.category,
    mood = EXCLUDED.mood,
    note = EXCLUDED.note,
    visibility = EXCLUDED.visibility,
    share_mood = EXCLUDED.share_mood,
    duration_minutes = EXCLUDED.duration_minutes,
    started_at = EXCLUDED.started_at,
    expires_at = EXCLUDED.expires_at,
    updated_at = EXCLUDED.updated_at;
END;
$function$;

REVOKE ALL ON FUNCTION public.ayfar_save_routine_status(text, text, text, text, text, text, boolean, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ayfar_save_routine_status(text, text, text, text, text, text, boolean, integer) TO authenticated;
