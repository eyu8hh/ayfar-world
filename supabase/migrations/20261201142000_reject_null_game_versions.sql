-- Reject NULL expected versions in the game RPC optimistic-concurrency guards.
-- This changes function definitions only; it does not update game rows or user data.
DO $migration$
DECLARE
  v_expected text[] := ARRAY[
    'ayfar_game_action',
    'ayfar_game_bank_answer',
    'ayfar_game_bank_next',
    'ayfar_game_bank_start',
    'ayfar_game_bank_timeout',
    'ayfar_game_guess_secret',
    'ayfar_game_set_secret',
    'ayfar_game_stop',
    'ayfar_game_update'
  ];
  v_function record;
  v_definition text;
  v_changed integer := 0;
  v_found text[] := ARRAY[]::text[];
BEGIN
  FOR v_function IN
    SELECT p.oid,
           p.proname,
           pg_catalog.pg_get_functiondef(p.oid) AS definition
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.proname = ANY (v_expected)
      AND pg_catalog.pg_get_function_identity_arguments(p.oid) ILIKE '%p_expected_version%'
    ORDER BY p.proname
  LOOP
    v_definition := pg_catalog.regexp_replace(
      v_function.definition,
      'if\s+v_game\.version\s*<>\s*p_expected_version\s+then',
      'IF v_game.version IS DISTINCT FROM p_expected_version THEN',
      'gi'
    );

    IF v_definition = v_function.definition THEN
      RAISE EXCEPTION
        'Expected optimistic-version guard was not found in public.%',
        v_function.proname;
    END IF;

    EXECUTE v_definition;
    v_changed := v_changed + 1;
    v_found := pg_catalog.array_append(v_found, v_function.proname);
  END LOOP;

  IF v_changed <> pg_catalog.cardinality(v_expected) THEN
    RAISE EXCEPTION
      'Expected to harden % game RPCs, updated %: %',
      pg_catalog.cardinality(v_expected),
      v_changed,
      v_found;
  END IF;
END
$migration$;
