-- Run once in the Supabase SQL editor. Makes the source link on explanations optional.
create or replace function public.post_create(
  p_token uuid, p_decision text, p_kind text, p_body text, p_src text default null,
  p_parent uuid default null, p_report_back boolean default false)
returns uuid language plpgsql security definer set search_path = public, priv as $$
declare v_p participants; v_stage text; v_body text := trim(coalesce(p_body,'')); v_id uuid;
begin
  v_p := priv.me(p_token);
  if v_p.id is null then raise exception 'Not joined'; end if;
  select stage into v_stage from decision_stages where session = v_p.session and decision_id = p_decision;
  if v_stage is null then raise exception 'Unknown decision'; end if;
  if p_kind not in ('off','q','op','ex') then raise exception 'Bad post type'; end if;
  if length(v_body) = 0 or length(v_body) > 1000 then raise exception 'Write something (under 1000 characters)'; end if;
  if p_report_back then
    if not (v_p.is_rep and v_stage = 'result' and p_kind = 'off') then raise exception 'Not allowed'; end if;
    p_parent := null;
  elsif v_stage <> 'open' then
    raise exception 'Posting is closed for this decision';
  end if;
  if p_kind = 'off' and not (v_p.is_rep or v_p.kind = 'team') then raise exception 'Only reps can post official updates'; end if;
  if p_parent is not null and not exists (
      select 1 from posts where id = p_parent and session = v_p.session
         and decision_id = p_decision and parent_id is null) then
    raise exception 'Cannot reply to that post'; end if;
  insert into posts(session, decision_id, author_id, kind, body, source_url, parent_id, report_back)
  values (v_p.session, p_decision, v_p.id, p_kind, v_body,
          case when p_kind = 'ex' then nullif(trim(coalesce(p_src,'')),'') end, p_parent, coalesce(p_report_back, false))
  returning id into v_id;
  return v_id;
end $$;
