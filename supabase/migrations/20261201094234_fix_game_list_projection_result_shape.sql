CREATE OR REPLACE FUNCTION public.ayfar_games_for_current_user(p_statuses text[] DEFAULT NULL::text[], p_limit integer DEFAULT 20)
 RETURNS SETOF ayfar_games
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً' USING errcode = '42501';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'حد النتائج غير صالح' USING errcode = '22023';
  END IF;
  IF p_statuses IS NOT NULL AND (
    cardinality(p_statuses)=0
    OR array_position(p_statuses,NULL) IS NOT NULL
    OR NOT (p_statuses <@ ARRAY['waiting','playing','finished','cancelled']::text[])
  ) THEN
    RAISE EXCEPTION 'مرشح حالة المباراة غير صالح' USING errcode = '22023';
  END IF;

  RETURN QUERY
  SELECT (private.ayfar_project_game_row(g)).*
  FROM public.ayfar_games AS g
  WHERE (g.host_id=v_user OR g.guest_id=v_user)
    AND (p_statuses IS NULL OR g.status=ANY(p_statuses))
  ORDER BY g.updated_at DESC
  LIMIT p_limit;
END;
$function$;