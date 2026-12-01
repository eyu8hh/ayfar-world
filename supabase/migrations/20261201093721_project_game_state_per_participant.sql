-- AYFAR WORLD: project game state per authenticated participant.
CREATE OR REPLACE FUNCTION private.ayfar_project_game_row(p_game public.ayfar_games)
RETURNS public.ayfar_games
LANGUAGE plpgsql STABLE SET search_path TO ''
AS $function$
DECLARE
  v_result public.ayfar_games := p_game;
  v_state jsonb;
  v_role text;
  v_answers jsonb;
  v_submitted jsonb;
  v_judgments jsonb;
  v_truth_choice jsonb;
  v_predictor text;
  v_round integer;
BEGIN
  IF p_game.id IS NULL OR auth.uid() IS NULL
     OR (auth.uid() <> p_game.host_id AND auth.uid() IS DISTINCT FROM p_game.guest_id) THEN
    RAISE EXCEPTION 'المباراة غير موجودة أو لست مشاركاً فيها' USING errcode = '42501';
  END IF;
  SELECT CASE
    WHEN lower(profile.role) = 'ayoub' THEN 'ayoub'
    WHEN lower(profile.role) IN ('farahati', 'farhati') THEN 'farahati'
    ELSE NULL
  END INTO v_role
  FROM public.profiles AS profile WHERE profile.id = auth.uid();
  IF v_role IS NULL THEN RAISE EXCEPTION 'الحساب غير مخوّل للمباراة' USING errcode = '42501'; END IF;
  v_state := coalesce(p_game.state, '{}'::jsonb);

  IF p_game.game_key IN ('qa','truth','thisorthat','compatibility','mixed','speed','riddles','geography','flags') THEN
    v_answers := coalesce(v_state->'answers', '{}'::jsonb);
    IF NOT (v_answers ? 'ayoub' AND v_answers ? 'farahati') THEN
      v_state := jsonb_set(v_state,'{answers}',jsonb_build_object(
        'ayoub',CASE WHEN v_role='ayoub' THEN v_answers->'ayoub' ELSE 'null'::jsonb END,
        'farahati',CASE WHEN v_role='farahati' THEN v_answers->'farahati' ELSE 'null'::jsonb END
      ),true);
    END IF;
  END IF;

  IF p_game.game_key = 'truth' THEN
    v_truth_choice := coalesce(v_state->'truthChoice', '{}'::jsonb);
    IF NOT (v_truth_choice ? 'ayoub' AND v_truth_choice ? 'farahati') THEN
      v_state := jsonb_set(v_state,'{truthChoice}',jsonb_build_object(
        'ayoub',CASE WHEN v_role='ayoub' THEN v_truth_choice->'ayoub' ELSE 'null'::jsonb END,
        'farahati',CASE WHEN v_role='farahati' THEN v_truth_choice->'farahati' ELSE 'null'::jsonb END
      ),true);
    END IF;
  END IF;

  IF p_game.game_key = 'who' THEN
    v_submitted := coalesce(v_state->'whoSubmitted', '{}'::jsonb);
    IF NOT (v_submitted ? 'ayoub' AND v_submitted ? 'farahati') THEN
      v_state := jsonb_set(v_state,'{truthAnswers}',jsonb_build_object(
        'ayoub',CASE WHEN v_role='ayoub' THEN v_state->'truthAnswers'->'ayoub' ELSE 'null'::jsonb END,
        'farahati',CASE WHEN v_role='farahati' THEN v_state->'truthAnswers'->'farahati' ELSE 'null'::jsonb END
      ),true);
      v_state := jsonb_set(v_state,'{guesses}',jsonb_build_object(
        'ayoub',CASE WHEN v_role='ayoub' THEN v_state->'guesses'->'ayoub' ELSE 'null'::jsonb END,
        'farahati',CASE WHEN v_role='farahati' THEN v_state->'guesses'->'farahati' ELSE 'null'::jsonb END
      ),true);
    END IF;
    v_judgments := coalesce(v_state->'whoJudgments', '{}'::jsonb);
    IF NOT (v_judgments ? 'ayoub' AND v_judgments ? 'farahati') THEN
      v_state := jsonb_set(v_state,'{whoJudgments}',jsonb_build_object(
        'ayoub',CASE WHEN v_role='ayoub' THEN v_judgments->'ayoub' ELSE 'null'::jsonb END,
        'farahati',CASE WHEN v_role='farahati' THEN v_judgments->'farahati' ELSE 'null'::jsonb END
      ),true);
    END IF;
  END IF;

  IF p_game.game_key = 'predict' THEN
    v_round := greatest(1, coalesce((v_state->>'round')::integer, 1));
    v_predictor := CASE WHEN mod(v_round, 2) = 1 THEN 'ayoub' ELSE 'farahati' END;
    IF v_role = v_predictor AND coalesce(v_state->>'prediction', '') = '' THEN
      v_state := v_state - 'actualChoice';
    END IF;
  END IF;

  v_result.state := v_state;
  RETURN v_result;
END;
$function$;
REVOKE ALL ON FUNCTION private.ayfar_project_game_row(public.ayfar_games) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ayfar_game_get(p_game_id uuid)
RETURNS public.ayfar_games LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_user uuid := auth.uid(); v_game public.ayfar_games;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول أولاً' USING errcode = '42501'; END IF;
  SELECT * INTO v_game FROM public.ayfar_games WHERE id=p_game_id AND (host_id=v_user OR guest_id=v_user);
  IF NOT FOUND THEN RAISE EXCEPTION 'المباراة غير موجودة أو لست مشاركاً فيها'; END IF;
  RETURN private.ayfar_project_game_row(v_game);
END;
$function$;
REVOKE ALL ON FUNCTION public.ayfar_game_get(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ayfar_game_get(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.ayfar_games_for_current_user(p_statuses text[] DEFAULT NULL,p_limit integer DEFAULT 20)
RETURNS SETOF public.ayfar_games LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول أولاً' USING errcode = '42501'; END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'حد النتائج غير صالح' USING errcode = '22023'; END IF;
  IF p_statuses IS NOT NULL AND (cardinality(p_statuses)=0 OR array_position(p_statuses,NULL) IS NOT NULL OR NOT (p_statuses <@ ARRAY['waiting','playing','finished','cancelled']::text[])) THEN
    RAISE EXCEPTION 'مرشح حالة المباراة غير صالح' USING errcode = '22023';
  END IF;
  RETURN QUERY SELECT private.ayfar_project_game_row(g)
  FROM public.ayfar_games AS g
  WHERE (g.host_id=v_user OR g.guest_id=v_user)
    AND (p_statuses IS NULL OR g.status=ANY(p_statuses))
  ORDER BY g.updated_at DESC LIMIT p_limit;
END;
$function$;
REVOKE ALL ON FUNCTION public.ayfar_games_for_current_user(text[],integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ayfar_games_for_current_user(text[],integer) TO authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.ayfar_games FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.ayfar_challenge_accept(p_challenge_id uuid)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_challenge public.ayfar_game_challenges;
  v_game public.ayfar_games;
begin
  if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
  select * into v_challenge from public.ayfar_game_challenges
    where id=p_challenge_id for update;
  if not found then raise exception 'هذا التحدي غير موجود'; end if;
  if v_challenge.to_user<>v_user then raise exception 'هذا التحدي ليس موجهاً إلى حسابك'; end if;
  if v_challenge.status<>'pending' then raise exception 'لم يعد هذا التحدي متاحاً'; end if;
  if v_challenge.created_at < now()-interval '30 minutes' then
    update public.ayfar_game_challenges set status='expired',updated_at=now()
      where id=p_challenge_id;
    return null;
  end if;

  insert into public.ayfar_games(game_key,host_id,guest_id,state,status)
    values(v_challenge.game_key,v_challenge.from_user,v_challenge.to_user,
      public.ayfar_game_initial_state(v_challenge.game_key,v_challenge.state),'playing')
    returning * into v_game;
  update public.ayfar_game_challenges set status='accepted',game_id=v_game.id,updated_at=now()
    where id=p_challenge_id;
  return private.ayfar_project_game_row(v_game);
end;
$function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_action(p_game_id uuid, p_expected_version bigint, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid(); v_role text; v_game public.ayfar_games;
 v_state jsonb; v_answers jsonb; v_scores jsonb; v_truth jsonb; v_guesses jsonb;
 v_submitted jsonb; v_judgments jsonb; v_round integer; v_index integer; v_order jsonb;
 v_predictor text; v_answer text; v_guess text; v_correct boolean; v_next_round integer;
begin
 if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
 if jsonb_typeof(coalesce(p_payload,'{}'::jsonb))<>'object' then raise exception 'بيانات الحركة غير صالحة'; end if;
 select * into v_game from public.ayfar_games where id=p_game_id for update;
 if not found then raise exception 'المباراة غير موجودة'; end if;
 if v_user<>v_game.host_id and (v_game.guest_id is null or v_user<>v_game.guest_id) then raise exception 'لست مشاركاً في هذه المباراة'; end if;
 if v_game.version<>p_expected_version then raise exception 'تغيرت المباراة على الهاتف الآخر؛ حدّث الحالة وحاول مجدداً'; end if;
 if v_game.status in ('finished','cancelled') then raise exception 'انتهت هذه المباراة'; end if;
 select lower(role) into v_role from public.profiles where id=v_user;
 if v_role='farhati' then v_role:='farahati'; end if;
 if v_role not in ('ayoub','farahati') then raise exception 'دور الحساب غير صالح'; end if;
 v_state:=coalesce(v_game.state,'{}'::jsonb);
 v_round:=greatest(1,coalesce((v_state->>'round')::integer,1));
 v_answers:=coalesce(v_state->'answers','{}'::jsonb);
 v_scores:=coalesce(v_state->'scores','{"ayoub":0,"farahati":0}'::jsonb);
 v_truth:=coalesce(v_state->'truthAnswers','{}'::jsonb);
 v_guesses:=coalesce(v_state->'guesses','{}'::jsonb);
 v_submitted:=coalesce(v_state->'whoSubmitted','{}'::jsonb);
 v_judgments:=coalesce(v_state->'whoJudgments','{}'::jsonb);

 if p_action='start' then
  if v_game.game_key not in ('who','thisorthat','qa','truth','predict','compatibility') then raise exception 'هذه اللعبة تستخدم مسار بدء آخر'; end if;
  if v_state->>'phase'='play' then return private.ayfar_project_game_row(v_game); end if;
  if v_state->>'phase'<>'ready' or v_game.guest_id is null then raise exception 'المباراة غير جاهزة للبدء'; end if;
  v_state:=v_state||jsonb_build_object('phase','play','round',1,'scores',jsonb_build_object('ayoub',0,'farahati',0),'answers','{}'::jsonb,'scoredRound',0,'turn','ayoub');
  update public.ayfar_games set state=v_state,status='playing',version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
  return private.ayfar_project_game_row(v_game);

 elsif p_action='answer' then
  if v_game.game_key not in ('qa','truth','thisorthat','compatibility') or v_state->>'phase'<>'play' then raise exception 'لا يمكن إرسال إجابة في هذه المرحلة'; end if;
  if v_answers ? v_role then raise exception 'لقد أرسلت إجابتك بالفعل'; end if;
  v_answer:=btrim(coalesce(p_payload->>'answer',''));
  if v_answer='' or length(v_answer)>600 then raise exception 'الإجابة فارغة أو طويلة جداً'; end if;
  if v_game.game_key='truth' and not (v_state->'truthChoice' ? v_role) then raise exception 'اختر صراحة أم تحدي أولاً'; end if;
  if v_game.game_key in ('thisorthat','compatibility') then
   v_order:=v_state->'questionOrder'->v_game.game_key;
   v_index:=v_round-1;
   if jsonb_typeof(v_order)='array' and jsonb_array_length(v_order)>0 then v_index:=(v_order->>((v_round-1)%jsonb_array_length(v_order)))::integer; end if;
   if not public.ayfar_game_choice_valid(v_game.game_key,v_index,v_answer) then raise exception 'هذا الاختيار لا يطابق خيارات السؤال الحالي'; end if;
  end if;
  v_answers:=v_answers||jsonb_build_object(v_role,v_answer);
  v_state:=v_state||jsonb_build_object('answers',v_answers);
  if v_answers ? 'ayoub' and v_answers ? 'farahati' then
   if v_game.game_key in ('qa','truth') then
    v_scores:=jsonb_build_object(
     'ayoub',coalesce((v_scores->>'ayoub')::integer,0)+case when v_answers->>'ayoub' not in ('[تم التخطي]','[انتهى الوقت]') then 1 else 0 end,
     'farahati',coalesce((v_scores->>'farahati')::integer,0)+case when v_answers->>'farahati' not in ('[تم التخطي]','[انتهى الوقت]') then 1 else 0 end);
   elsif v_answers->>'ayoub'=v_answers->>'farahati' then
    v_scores:=jsonb_build_object('ayoub',coalesce((v_scores->>'ayoub')::integer,0)+1,'farahati',coalesce((v_scores->>'farahati')::integer,0)+1);
   end if;
   v_state:=v_state||jsonb_build_object('scores',v_scores,'scoredRound',v_round);
  end if;

 elsif p_action='truth_choice' then
  if v_game.game_key<>'truth' or v_state->>'phase'<>'play' then raise exception 'اختيار البطاقة غير متاح'; end if;
  if p_payload->>'choice' not in ('صراحة','تحدي') then raise exception 'اختيار غير صالح'; end if;
  if v_state->'truthChoice' ? v_role then raise exception 'لقد اخترت بطاقتك بالفعل'; end if;
  v_state:=v_state||jsonb_build_object('truthChoice',coalesce(v_state->'truthChoice','{}'::jsonb)||jsonb_build_object(v_role,p_payload->>'choice'));

 elsif p_action='truth_skip' then
  if v_game.game_key<>'truth' or v_state->>'phase'<>'play' then raise exception 'لا يمكن تخطي البطاقة الآن'; end if;
  if v_answers ? v_role then raise exception 'لقد أرسلت ردك بالفعل'; end if;
  if not (v_state->'truthChoice' ? v_role) then raise exception 'اختر صراحة أم تحدي أولاً'; end if;
  v_answers:=v_answers||jsonb_build_object(v_role,'[تم التخطي]');
  v_state:=v_state||jsonb_build_object('answers',v_answers);
  if v_answers ? 'ayoub' and v_answers ? 'farahati' then
   v_scores:=jsonb_build_object('ayoub',coalesce((v_scores->>'ayoub')::integer,0)+case when v_answers->>'ayoub' not in ('[تم التخطي]','[انتهى الوقت]') then 1 else 0 end,'farahati',coalesce((v_scores->>'farahati')::integer,0)+case when v_answers->>'farahati' not in ('[تم التخطي]','[انتهى الوقت]') then 1 else 0 end);
   v_state:=v_state||jsonb_build_object('scores',v_scores,'scoredRound',v_round);
  end if;

 elsif p_action='who_submit' then
  if v_game.game_key<>'who' or v_state->>'phase'<>'play' then raise exception 'هذه الحركة غير متاحة في هذه اللعبة'; end if;
  if v_submitted ? v_role then raise exception 'لقد أرسلت إجابتك وتخمينك بالفعل'; end if;
  v_answer:=btrim(coalesce(p_payload->>'answer','')); v_guess:=btrim(coalesce(p_payload->>'guess',''));
  if v_answer='' or v_guess='' or length(v_answer)>300 or length(v_guess)>300 then raise exception 'أكمل الإجابة والتخمين ضمن الحد المسموح'; end if;
  v_truth:=v_truth||jsonb_build_object(v_role,v_answer);
  v_guesses:=v_guesses||jsonb_build_object(v_role,v_guess);
  v_submitted:=v_submitted||jsonb_build_object(v_role,true);
  v_state:=v_state||jsonb_build_object('truthAnswers',v_truth,'guesses',v_guesses,'whoSubmitted',v_submitted);

 elsif p_action='who_judge' then
  if v_game.game_key<>'who' or v_state->>'phase'<>'play' then raise exception 'التقييم غير متاح'; end if;
  if not (v_submitted ? 'ayoub' and v_submitted ? 'farahati') then raise exception 'ننتظر إجابة الطرفين أولاً'; end if;
  if v_judgments ? v_role then raise exception 'لقد سجلت تقييمك بالفعل'; end if;
  if p_payload->>'correct' not in ('true','false') then raise exception 'تقييم غير صالح'; end if;
  v_judgments:=v_judgments||jsonb_build_object(v_role,(p_payload->>'correct')::boolean);
  v_state:=v_state||jsonb_build_object('whoJudgments',v_judgments);
  if v_judgments ? 'ayoub' and v_judgments ? 'farahati' then
   if coalesce((v_judgments->>'ayoub')::boolean,false) then v_scores:=jsonb_set(v_scores,'{farahati}',to_jsonb(coalesce((v_scores->>'farahati')::integer,0)+1),true); end if;
   if coalesce((v_judgments->>'farahati')::boolean,false) then v_scores:=jsonb_set(v_scores,'{ayoub}',to_jsonb(coalesce((v_scores->>'ayoub')::integer,0)+1),true); end if;
   v_state:=v_state||jsonb_build_object('scores',v_scores,'whoScoredRound',v_round,'scoredRound',v_round);
  end if;

 elsif p_action='predict_actual' then
  if v_game.game_key<>'predict' or v_state->>'phase'<>'play' then raise exception 'اختيار التوقع غير متاح'; end if;
  v_predictor:=case when v_round%2=1 then 'ayoub' else 'farahati' end;
  if v_role<>(case when v_predictor='ayoub' then 'farahati' else 'ayoub' end) then raise exception 'هذا الاختيار مخصص للطرف الآخر'; end if;
  if coalesce(v_state->>'actualChoice','')<>'' then raise exception 'تم تثبيت الاختيار الحقيقي بالفعل'; end if;
  v_answer:=btrim(coalesce(p_payload->>'choice',''));
  if v_answer='' or length(v_answer)>300 then raise exception 'اكتب اختياراً صالحاً'; end if;
  v_state:=v_state||jsonb_build_object('actualChoice',v_answer);

 elsif p_action='predict_guess' then
  if v_game.game_key<>'predict' or v_state->>'phase'<>'play' then raise exception 'التوقع غير متاح'; end if;
  v_predictor:=case when v_round%2=1 then 'ayoub' else 'farahati' end;
  if v_role<>v_predictor then raise exception 'التوقع مخصص للطرف المتوقع منه'; end if;
  if coalesce(v_state->>'actualChoice','')='' then raise exception 'ننتظر الاختيار الحقيقي أولاً'; end if;
  if coalesce(v_state->>'prediction','')<>'' then raise exception 'لقد أرسلت توقعك بالفعل'; end if;
  v_guess:=btrim(coalesce(p_payload->>'prediction',''));
  if v_guess='' or length(v_guess)>300 then raise exception 'اكتب توقعاً صالحاً'; end if;
  v_state:=v_state||jsonb_build_object('prediction',v_guess);
  if public.ayfar_game_normalize_text(v_guess)=public.ayfar_game_normalize_text(v_state->>'actualChoice') then
   v_scores:=jsonb_set(v_scores,array[v_predictor],to_jsonb(coalesce((v_scores->>v_predictor)::integer,0)+1),true);
  end if;
  v_state:=v_state||jsonb_build_object('scores',v_scores,'predictScoredRound',v_round,'scoredRound',v_round);

 elsif p_action='next' then
  if v_state->>'phase'<>'play' then raise exception 'لا يمكن الانتقال في هذه المرحلة'; end if;
  if v_game.game_key='who' then
   if not (v_judgments ? 'ayoub' and v_judgments ? 'farahati') or coalesce((v_state->>'whoScoredRound')::integer,0)<>v_round then raise exception 'ننتظر التقييمين واحتساب النتيجة'; end if;
  elsif v_game.game_key='predict' then
   if coalesce(v_state->>'actualChoice','')='' or coalesce(v_state->>'prediction','')='' or coalesce((v_state->>'predictScoredRound')::integer,0)<>v_round then raise exception 'ننتظر الاختيار والتوقع واحتساب النتيجة'; end if;
  else
   if not (v_answers ? 'ayoub' and v_answers ? 'farahati') or coalesce((v_state->>'scoredRound')::integer,0)<>v_round then raise exception 'ننتظر إجابة الطرفين واحتساب النتيجة'; end if;
  end if;
  v_next_round:=v_round+1;
  v_state:=v_state-array['answers','truthChoice','truthAnswers','guesses','whoSubmitted','whoJudgments','whoScoredRound','actualChoice','prediction','predictScoredRound','roundResult'];
  v_state:=v_state||jsonb_build_object('round',v_next_round,'phase',case when v_next_round>coalesce((v_state->>'total')::integer,5) then 'finished' else 'play' end,'answers','{}'::jsonb,'truthChoice','{}'::jsonb,'scoredRound',0);
  if v_next_round>coalesce((v_game.state->>'total')::integer,5) then
   update public.ayfar_games set state=v_state,status='finished',version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
  else
   update public.ayfar_games set state=v_state,version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
  end if;
  return private.ayfar_project_game_row(v_game);
 else
  raise exception 'نوع الحركة غير معروف';
 end if;
 update public.ayfar_games set state=v_state,version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
 return private.ayfar_project_game_row(v_game);
end; $function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_bank_answer(p_game_id uuid, p_expected_version bigint, p_answer text)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid(); v_role text; v_game public.ayfar_games; v_round integer; v_index integer; v_count integer;
 v_q ayfar_private.game_question_bank; v_answers jsonb; v_expected text; v_scores jsonb; v_result jsonb; v_points integer;
begin
 if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
 select * into v_game from public.ayfar_games where id=p_game_id for update;
 if not found then raise exception 'المباراة غير موجودة'; end if;
 if v_user<>v_game.host_id and (v_game.guest_id is null or v_user<>v_game.guest_id) then raise exception 'لست مشاركاً في هذه المباراة'; end if;
 select lower(role) into v_role from public.profiles where id=v_user;
 if v_role='farhati' then v_role:='farahati'; end if;
 if v_role not in ('ayoub','farahati') then raise exception 'دور الحساب غير صالح'; end if;
 if v_game.game_key not in ('mixed','speed','riddles','geography','flags') or v_game.state->>'phase'<>'play' then raise exception 'المباراة ليست في مرحلة الإجابة'; end if;
 if v_game.version<>p_expected_version then raise exception 'تغيرت الجولة؛ حدّث الحالة ثم أعد المحاولة'; end if;
 if coalesce(v_game.state->'answers'->>v_role,'')<>'' then raise exception 'لقد ثبّت إجابتك بالفعل'; end if;
 if v_game.game_key='speed' and coalesce((v_game.state->>'deadlineAt')::numeric,0)<=(extract(epoch from clock_timestamp())*1000) then raise exception 'انتهى وقت الإجابة'; end if;
 v_round:=greatest(1,coalesce((v_game.state->>'round')::integer,1));
 select count(*) into v_count from ayfar_private.game_question_bank where game_key=v_game.game_key;
 if v_count=0 then raise exception 'بنك الأسئلة غير متاح'; end if;
 v_index:=(v_round-1)%v_count;
 if jsonb_typeof(v_game.state->'questionOrder'->v_game.game_key)='array' and jsonb_array_length(v_game.state->'questionOrder'->v_game.game_key)>0 then
  v_index:=((v_game.state->'questionOrder'->v_game.game_key)->>((v_round-1)%jsonb_array_length(v_game.state->'questionOrder'->v_game.game_key)))::integer;
 end if;
 select * into v_q from ayfar_private.game_question_bank where game_key=v_game.game_key and question_index=v_index;
 if not found then raise exception 'السؤال الحالي غير صالح'; end if;
 if not exists(select 1 from jsonb_array_elements_text(v_q.options) o(value) where o.value=p_answer) then raise exception 'الاختيار غير موجود ضمن إجابات السؤال'; end if;
 v_answers:=coalesce(v_game.state->'answers','{}'::jsonb)||jsonb_build_object(v_role,p_answer);
 v_scores:=coalesce(v_game.state->'scores','{"ayoub":0,"farahati":0}'::jsonb);
 v_result:=null;
 if v_answers ? 'ayoub' and v_answers ? 'farahati' then
  v_expected:=v_q.options->>v_q.correct_answer;
  v_points:=case when v_game.game_key='speed' then 1 else 2 end;
  v_scores:=jsonb_build_object('ayoub',coalesce((v_scores->>'ayoub')::integer,0)+case when v_answers->>'ayoub'=v_expected then v_points else 0 end,'farahati',coalesce((v_scores->>'farahati')::integer,0)+case when v_answers->>'farahati'=v_expected then v_points else 0 end);
  v_result:=jsonb_build_object('correctAnswer',v_expected,'explanation',v_q.explanation,'ayoub',jsonb_build_object('correct',v_answers->>'ayoub'=v_expected,'points',case when v_answers->>'ayoub'=v_expected then v_points else 0 end),'farahati',jsonb_build_object('correct',v_answers->>'farahati'=v_expected,'points',case when v_answers->>'farahati'=v_expected then v_points else 0 end));
 end if;
 update public.ayfar_games set state=state||jsonb_build_object('answers',v_answers,'scores',v_scores,'bankResult',v_result,'scoredRound',case when v_result is null then coalesce((state->>'scoredRound')::integer,0) else v_round end),version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
 return private.ayfar_project_game_row(v_game);
end $function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_bank_next(p_game_id uuid, p_expected_version bigint)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=auth.uid(); v_game public.ayfar_games; v_round integer; v_deadline timestamptz;
begin
 if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
 select * into v_game from public.ayfar_games where id=p_game_id for update;
 if not found then raise exception 'المباراة غير موجودة'; end if;
 if v_user<>v_game.host_id and (v_game.guest_id is null or v_user<>v_game.guest_id) then raise exception 'لست مشاركاً في هذه المباراة'; end if;
 if v_game.game_key not in ('mixed','speed','riddles','geography','flags') or v_game.state->>'phase'<>'play' then raise exception 'لا يمكن الانتقال الآن'; end if;
 if v_game.version<>p_expected_version then raise exception 'تغيرت المباراة؛ حدّث الحالة'; end if;
 if not (coalesce(v_game.state->'answers','{}'::jsonb) ? 'ayoub' and coalesce(v_game.state->'answers','{}'::jsonb) ? 'farahati') then raise exception 'ننتظر إجابة الطرفين'; end if;
 if coalesce((v_game.state->>'scoredRound')::integer,0)<>coalesce((v_game.state->>'round')::integer,1) or v_game.state->'bankResult' is null or v_game.state->'bankResult'='null'::jsonb then raise exception 'لم تُحتسب نتيجة الجولة على الخادم بعد'; end if;
 v_round:=coalesce((v_game.state->>'round')::integer,1)+1;
 if v_round>coalesce((v_game.state->>'total')::integer,10) then
  update public.ayfar_games set state=state||jsonb_build_object('round',v_round,'phase','finished'),status='finished',version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
 else
  if v_game.game_key='speed' then v_deadline:=clock_timestamp()+interval '15 seconds'; end if;
  update public.ayfar_games set state=state||jsonb_build_object('round',v_round,'phase','play','answers','{}'::jsonb,'bankResult',null,'deadlineAt',case when v_deadline is null then null else floor(extract(epoch from v_deadline)*1000)::bigint end),version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
 end if;
 return private.ayfar_project_game_row(v_game);
end $function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_bank_start(p_game_id uuid, p_expected_version bigint)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=auth.uid(); v_game public.ayfar_games; v_deadline timestamptz;
begin
 if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
 select * into v_game from public.ayfar_games where id=p_game_id for update;
 if not found then raise exception 'المباراة غير موجودة'; end if;
 if v_user<>v_game.host_id and (v_game.guest_id is null or v_user<>v_game.guest_id) then raise exception 'لست مشاركاً في هذه المباراة'; end if;
 if v_game.game_key not in ('mixed','speed','riddles','geography','flags') then raise exception 'هذه اللعبة لا تستخدم هذا المسار'; end if;
 if v_game.version<>p_expected_version then raise exception 'تغيرت المباراة على الهاتف الآخر؛ حدّث الحالة وحاول مجدداً'; end if;
 if v_game.state->>'phase'='play' then
  if v_game.game_key='speed' and coalesce((v_game.state->>'deadlineAt')::numeric,0)<=0 then
   v_deadline:=clock_timestamp()+interval '15 seconds';
   update public.ayfar_games set state=state||jsonb_build_object('deadlineAt',floor(extract(epoch from v_deadline)*1000)::bigint),version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
  end if;
  return private.ayfar_project_game_row(v_game);
 end if;
 if v_game.state->>'phase'<>'ready' then raise exception 'لا يمكن بدء هذه المباراة الآن'; end if;
 if v_game.guest_id is null then raise exception 'بانتظار انضمام الطرف الآخر'; end if;
 if v_game.game_key='speed' then v_deadline:=clock_timestamp()+interval '15 seconds'; end if;
 update public.ayfar_games set state=state||jsonb_build_object('phase','play','round',1,'scores',jsonb_build_object('ayoub',0,'farahati',0),'answers','{}'::jsonb,'bankResult',null,'scoredRound',0,'speedExpiredRound',0,'deadlineAt',case when v_deadline is null then null else floor(extract(epoch from v_deadline)*1000)::bigint end),status='playing',version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
 return private.ayfar_project_game_row(v_game);
end $function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_bank_timeout(p_game_id uuid, p_expected_version bigint)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=auth.uid(); v_game public.ayfar_games; v_round integer; v_index integer; v_count integer; v_q ayfar_private.game_question_bank; v_answers jsonb; v_scores jsonb; v_expected text;
begin
 if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
 select * into v_game from public.ayfar_games where id=p_game_id for update;
 if not found then raise exception 'المباراة غير موجودة'; end if;
 if v_user<>v_game.host_id and (v_game.guest_id is null or v_user<>v_game.guest_id) then raise exception 'لست مشاركاً في هذه المباراة'; end if;
 if v_game.game_key<>'speed' or v_game.state->>'phase'<>'play' then raise exception 'لا ينطبق انتهاء الوقت على هذه المباراة'; end if;
 if v_game.version<>p_expected_version then raise exception 'تغيرت حالة المؤقت؛ حدّث المباراة'; end if;
 if coalesce((v_game.state->>'deadlineAt')::numeric,0)>extract(epoch from clock_timestamp())*1000 then raise exception 'ما زال وقت الإجابة متاحاً'; end if;
 v_round:=coalesce((v_game.state->>'round')::integer,1);
  if coalesce((v_game.state->>'scoredRound')::integer,0)=v_round and v_game.state->'bankResult' is not null and v_game.state->'bankResult'<>'null'::jsonb then return private.ayfar_project_game_row(v_game); end if;
 v_answers:=coalesce(v_game.state->'answers','{}'::jsonb);
 if not (v_answers ? 'ayoub') then v_answers:=v_answers||jsonb_build_object('ayoub','[انتهى الوقت]'); end if;
 if not (v_answers ? 'farahati') then v_answers:=v_answers||jsonb_build_object('farahati','[انتهى الوقت]'); end if;
 select count(*) into v_count from ayfar_private.game_question_bank where game_key='speed';
 v_index:=(v_round-1)%v_count;
 if jsonb_typeof(v_game.state->'questionOrder'->'speed')='array' and jsonb_array_length(v_game.state->'questionOrder'->'speed')>0 then v_index:=((v_game.state->'questionOrder'->'speed')->>((v_round-1)%jsonb_array_length(v_game.state->'questionOrder'->'speed')))::integer; end if;
 select * into v_q from ayfar_private.game_question_bank where game_key='speed' and question_index=v_index;
 v_expected:=v_q.options->>v_q.correct_answer;
 v_scores:=coalesce(v_game.state->'scores','{"ayoub":0,"farahati":0}'::jsonb);
 v_scores:=jsonb_build_object('ayoub',coalesce((v_scores->>'ayoub')::integer,0)+case when v_answers->>'ayoub'=v_expected then 1 else 0 end,'farahati',coalesce((v_scores->>'farahati')::integer,0)+case when v_answers->>'farahati'=v_expected then 1 else 0 end);
 update public.ayfar_games set state=state||jsonb_build_object('answers',v_answers,'scores',v_scores,'bankResult',jsonb_build_object('correctAnswer',v_expected,'explanation',v_q.explanation,'ayoub',jsonb_build_object('correct',v_answers->>'ayoub'=v_expected,'points',case when v_answers->>'ayoub'=v_expected then 1 else 0 end),'farahati',jsonb_build_object('correct',v_answers->>'farahati'=v_expected,'points',case when v_answers->>'farahati'=v_expected then 1 else 0 end)),'scoredRound',v_round,'speedExpiredRound',v_round),version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
 return private.ayfar_project_game_row(v_game);
end $function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_create(p_game_key text, p_state jsonb DEFAULT '{}'::jsonb)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=auth.uid(); v_role text; v_game public.ayfar_games;
begin
 if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
 select lower(role) into v_role from public.profiles where id=v_user;
 if coalesce(v_role,'') not in ('ayoub','farhati','farahati') then raise exception 'الحساب غير مخوّل للعب'; end if;
 if p_game_key not in ('who','thisorthat','qa','truth','speed','predict','compatibility','riddles','flags','geography','mixed') then raise exception 'لعبة غير معروفة'; end if;
 insert into public.ayfar_games(game_key,host_id,state)
 values(p_game_key,v_user,public.ayfar_game_initial_state(p_game_key,p_state))
 returning * into v_game;
 return private.ayfar_project_game_row(v_game);
end $function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_join(p_game_id uuid)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
                          declare v_user uuid := auth.uid(); v_game public.ayfar_games; v_role text;
                          begin
                           if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
                            select lower(role) into v_role from public.profiles where id=v_user;
                             if v_role not in ('ayoub','farhati','farahati') then raise exception 'الحساب غير مخوّل للعب'; end if;
                              select * into v_game from public.ayfar_games where id=p_game_id for update;
                               if not found then raise exception 'المباراة غير موجودة'; end if;
                                if v_game.host_id=v_user then return private.ayfar_project_game_row(v_game); end if;
                                 if v_game.guest_id is not null and v_game.guest_id<>v_user then raise exception 'هذه المباراة ممتلئة'; end if;
                                  if v_game.status<>'waiting' then raise exception 'المباراة لم تعد متاحة للانضمام'; end if;
                                   update public.ayfar_games set guest_id=v_user,status='playing',version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
                                    return private.ayfar_project_game_row(v_game);
                                    end $function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_set_secret(p_game_id uuid, p_expected_version bigint, p_secret text)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
              declare
                v_user uuid := auth.uid();
                  v_game public.ayfar_games;
                    v_role text;
                    begin
                      if v_user is null then
                          raise exception 'يجب تسجيل الدخول أولاً';
                            end if;

                              select * into v_game
                                from public.ayfar_games
                                  where id = p_game_id
                                    for update;

                                      if not found or v_user not in (v_game.host_id, v_game.guest_id) then
                                          raise exception 'المباراة غير موجودة أو لست مشاركاً فيها';
                                            end if;

                                              if v_game.version <> p_expected_version then
                                                  raise exception 'تغيرت المباراة؛ حدّث الحالة وحاول مجدداً';
                                                    end if;

                                                      if v_game.game_key not in ('twenty', 'word') then
                                                          raise exception 'هذه اللعبة لا تستخدم كلمة سرية';
                                                            end if;

                                                              if v_game.status <> 'playing' then
                                                                  raise exception 'المباراة ليست قيد اللعب';
                                                                    end if;

                                                                      if coalesce(v_game.state->>'owner', '') <> '' then
                                                                          raise exception 'تم تثبيت الكلمة السرية بالفعل';
                                                                            end if;

                                                                              select lower(role) into v_role
                                                                                from public.profiles
                                                                                  where id = v_user;

                                                                                    if v_role = 'farahati' then
                                                                                        v_role := 'farhati';
                                                                                          end if;

                                                                                            if v_game.state->>'turn' is distinct from v_role then
                                                                                                raise exception 'ليس دورك لتثبيت الكلمة السرية';
                                                                                                  end if;

                                                                                                    if v_role not in ('ayoub', 'farhati') then
                                                                                                        raise exception 'الحساب غير مخوّل';
                                                                                                          end if;

                                                                                                            if length(trim(coalesce(p_secret, ''))) not between 1 and 200 then
                                                                                                                raise exception 'الكلمة السرية مطلوبة (حتى 200 حرف)';
                                                                                                                  end if;

                                                                                                                    insert into public.ayfar_game_secrets(game_id, owner_id, secret)
                                                                                                                      values (p_game_id, v_user, trim(p_secret));

                                                                                                                        update public.ayfar_games
                                                                                                                          set state =
                                                                                                                              jsonb_set(
                                                                                                                                    jsonb_set(coalesce(state, '{}'::jsonb), '{owner}', to_jsonb(v_role)),
                                                                                                                                          '{turn}',
                                                                                                                                                to_jsonb(
                                                                                                                                                        case
                                                                                                                                                                  when game_key = 'twenty' and v_role = 'ayoub' then 'farhati'
                                                                                                                                                                            when game_key = 'twenty' then 'ayoub'
                                                                                                                                                                                      else v_role
                                                                                                                                                                                              end
                                                                                                                                                                                                    )
                                                                                                                                                                                                        ),
                                                                                                                                                                                                            version = version + 1,
                                                                                                                                                                                                                updated_at = now()
                                                                                                                                                                                                                  where id = p_game_id
                                                                                                                                                                                                                    returning * into v_game;

                                                                                                                                                                                                                      return private.ayfar_project_game_row(v_game);
                                                                                                                                                                                                                      end;
                                                                                                                                                                                                                      $function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_stop(p_game_id uuid, p_expected_version bigint)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_game public.ayfar_games;
begin
  if v_user is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  select lower(p.role) into v_role
  from public.profiles p
  where p.id = v_user;

  if v_role = 'farhati' then v_role := 'farahati'; end if;
  if v_role not in ('ayoub', 'farahati') then
    raise exception 'الحساب غير مخوّل لإيقاف المباراة';
  end if;

  select * into v_game
  from public.ayfar_games g
  where g.id = p_game_id
  for update;

  if not found then raise exception 'المباراة غير موجودة'; end if;
  if v_user not in (v_game.host_id, v_game.guest_id) then
    raise exception 'لست مشاركاً في هذه المباراة';
  end if;
  if v_game.version <> p_expected_version then
    raise exception 'تغيرت المباراة على الهاتف الآخر؛ حدّث الحالة وحاول مجدداً';
  end if;
  if v_game.status in ('finished', 'cancelled') then
    raise exception 'هذه المباراة متوقفة بالفعل';
  end if;

  update public.ayfar_games
  set state = coalesce(state, '{}'::jsonb) || jsonb_build_object(
        'phase', 'finished',
        'endedEarly', true,
        'stoppedBy', v_role,
        'stoppedAt', clock_timestamp()
      ),
      status = 'cancelled',
      version = version + 1,
      updated_at = clock_timestamp()
  where id = p_game_id
  returning * into v_game;

  return private.ayfar_project_game_row(v_game);
end;
$function$;

CREATE OR REPLACE FUNCTION public.ayfar_game_update(p_game_id uuid, p_expected_version bigint, p_state jsonb, p_status text DEFAULT NULL::text)
 RETURNS ayfar_games
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=auth.uid(); v_game public.ayfar_games; v_chat jsonb; v_next jsonb;
begin
 if v_user is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
 select * into v_game from public.ayfar_games where id=p_game_id for update;
 if not found then raise exception 'المباراة غير موجودة'; end if;
 if v_user<>v_game.host_id and (v_game.guest_id is null or v_user<>v_game.guest_id) then raise exception 'لست مشاركاً في هذه المباراة'; end if;
 if v_game.version<>p_expected_version then raise exception 'تغيرت المباراة على الهاتف الآخر؛ حدّث الحالة وحاول مجدداً'; end if;
 if v_game.status in ('finished','cancelled') then raise exception 'انتهت هذه المباراة'; end if;
 v_chat:=jsonb_build_object(
  'chatMessages',coalesce(nullif(p_state->'chatMessages','null'::jsonb),v_game.state->'chatMessages'),
  'chatReadAt',coalesce(nullif(p_state->'chatReadAt','null'::jsonb),v_game.state->'chatReadAt'),
  'chatTyping',coalesce(nullif(p_state->'chatTyping','null'::jsonb),v_game.state->'chatTyping'),
  'lastChatAt',coalesce(nullif(p_state->'lastChatAt','null'::jsonb),v_game.state->'lastChatAt'),
  'chatReactions',coalesce(nullif(p_state->'chatReactions','null'::jsonb),v_game.state->'chatReactions')
 );
 v_next:=(v_game.state-array['chatMessages','chatReadAt','chatTyping','lastChatAt','chatReactions'])||v_chat;
 update public.ayfar_games set state=v_next,version=version+1,updated_at=now() where id=p_game_id returning * into v_game;
 return private.ayfar_project_game_row(v_game);
end; $function$;
