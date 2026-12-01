-- Serialize pet-care actions per avatar so concurrent requests cannot bypass the cooldown.
-- The row lock is held until this function's transaction commits.
CREATE OR REPLACE FUNCTION public.ayfar_care_for_pet(
  p_pet_owner uuid,
  p_action text
)
RETURNS public.ayfar_pets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_pet public.ayfar_pets;
  v_xp integer := 8;
BEGIN
  IF p_action IS NULL OR p_action NOT IN (
    'feed', 'water', 'play', 'sleep', 'bath', 'gift', 'cuddle', 'clean'
  ) THEN
    RAISE EXCEPTION 'Unknown care action';
  END IF;

  IF auth.uid() IS NULL
     OR NOT public.ayfar_is_routine_partner(p_pet_owner) THEN
    RAISE EXCEPTION 'Only the partner can care for this avatar';
  END IF;

  -- Lock before checking the cooldown. Concurrent requests for the same pet
  -- wait here and then observe the first transaction's committed care-log row.
  SELECT pet.*
    INTO v_pet
    FROM public.ayfar_pets AS pet
   WHERE pet.owner_id = p_pet_owner
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Avatar not created yet';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.ayfar_pet_care_log AS care_log
     WHERE care_log.pet_owner = p_pet_owner
       AND care_log.cared_by = auth.uid()
       AND care_log.action_key = p_action
       AND care_log.created_at > pg_catalog.clock_timestamp() - INTERVAL '90 seconds'
  ) THEN
    RAISE EXCEPTION 'Please wait a little before repeating this action';
  END IF;

  UPDATE public.ayfar_pets AS pet
     SET hunger = greatest(0, least(100,
           pet.hunger - floor(extract(epoch FROM (pg_catalog.clock_timestamp() - pet.updated_at)) / 3600 * 2)::integer
           + CASE WHEN p_action = 'feed' THEN 28 ELSE 0 END)),
         thirst = greatest(0, least(100,
           pet.thirst - floor(extract(epoch FROM (pg_catalog.clock_timestamp() - pet.updated_at)) / 3600 * 3)::integer
           + CASE WHEN p_action = 'water' THEN 30 ELSE 0 END)),
         energy = greatest(0, least(100,
           pet.energy - floor(extract(epoch FROM (pg_catalog.clock_timestamp() - pet.updated_at)) / 3600 * 2)::integer
           + CASE WHEN p_action = 'sleep' THEN 32 WHEN p_action = 'play' THEN -14 ELSE 0 END)),
         hygiene = greatest(0, least(100,
           pet.hygiene - floor(extract(epoch FROM (pg_catalog.clock_timestamp() - pet.updated_at)) / 3600)::integer
           + CASE WHEN p_action = 'bath' THEN 32 WHEN p_action = 'clean' THEN 18 ELSE 0 END)),
         happiness = greatest(0, least(100,
           pet.happiness - floor(extract(epoch FROM (pg_catalog.clock_timestamp() - pet.updated_at)) / 3600)::integer
           + CASE WHEN p_action = 'play' THEN 24 WHEN p_action = 'gift' THEN 28 WHEN p_action = 'cuddle' THEN 18 ELSE 0 END)),
         xp = pet.xp + v_xp,
         level = least(1000, ((pet.xp + v_xp) / 100) + 1),
         updated_at = pg_catalog.clock_timestamp()
   WHERE pet.owner_id = p_pet_owner
   RETURNING pet.* INTO v_pet;

  INSERT INTO public.ayfar_pet_care_log (pet_owner, cared_by, action_key, created_at)
  VALUES (p_pet_owner, auth.uid(), p_action, pg_catalog.clock_timestamp());

  RETURN v_pet;
END;
$function$;

REVOKE ALL ON FUNCTION public.ayfar_care_for_pet(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ayfar_care_for_pet(uuid, text) TO authenticated;
