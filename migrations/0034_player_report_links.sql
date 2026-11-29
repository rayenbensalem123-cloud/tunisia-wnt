-- Private, free post-match report links.
--
-- Each player card gets a secret token. Staff copy a link like
--   https://tunisia-wnt.vercel.app/report?t=<uuid>
-- and send it to the player. She opens it on her phone, fills the form and
-- the report lands in club_match_reports, where staff review it in the
-- existing Club Reports panel. No login, no new service, no cost.
--
-- The token is the only credential: keep the link private (same idea as an
-- unlisted form). Rotating it is a one-line UPDATE in the SQL editor.

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS report_token uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX IF NOT EXISTS members_report_token_idx ON public.members (report_token);

CREATE OR REPLACE FUNCTION public.player_by_report_token(p_token uuid)
RETURNS TABLE (id bigint, name text, team_category text, club text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT id, name, team_category, club FROM public.members WHERE report_token = p_token;
$$;

GRANT EXECUTE ON FUNCTION public.player_by_report_token(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_player_report(p_token uuid, p_data jsonb)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_member bigint;
  v_id bigint;
  v_dnp boolean;
  n text;
BEGIN
  SELECT id INTO v_member FROM public.members WHERE report_token = p_token;
  IF v_member IS NULL THEN
    RAISE EXCEPTION 'Invalid report link' USING ERRCODE = '42501';
  END IF;

  v_dnp := (p_data->>'did_not_play') = 'true';

  INSERT INTO public.club_match_reports (
    member_id, match_date, opponent, competition, result, notes,
    minutes_played, goals, assists, yellow_cards, red_cards,
    is_starting, rating, highlights_url, position_played,
    did_not_play, had_injury, injury_notes
  ) VALUES (
    v_member,
    left(coalesce(p_data->>'match_date',''), 30),
    left(coalesce(p_data->>'opponent',''), 120),
    left(coalesce(p_data->>'competition',''), 120),
    left(coalesce(p_data->>'result',''), 30),
    left(coalesce(p_data->>'notes',''), 1000),
    CASE WHEN v_dnp THEN 0 ELSE
      CASE WHEN p_data->>'minutes_played' ~ '^\d{1,3}$' THEN (p_data->>'minutes_played')::int ELSE 0 END END,
    CASE WHEN v_dnp THEN 0 ELSE
      CASE WHEN p_data->>'goals' ~ '^\d{1,3}$' THEN (p_data->>'goals')::int ELSE 0 END END,
    CASE WHEN v_dnp THEN 0 ELSE
      CASE WHEN p_data->>'assists' ~ '^\d{1,3}$' THEN (p_data->>'assists')::int ELSE 0 END END,
    CASE WHEN v_dnp THEN 0 ELSE
      CASE WHEN p_data->>'yellow_cards' ~ '^\d$' THEN (p_data->>'yellow_cards')::int ELSE 0 END END,
    CASE WHEN v_dnp THEN 0 ELSE
      CASE WHEN p_data->>'red_cards' ~ '^\d$' THEN (p_data->>'red_cards')::int ELSE 0 END END,
    CASE WHEN v_dnp OR (p_data->>'is_starting') NOT IN ('true','false') THEN NULL
         ELSE (p_data->>'is_starting')::boolean END,
    CASE WHEN v_dnp THEN NULL ELSE
      CASE WHEN p_data->>'rating' ~ '^\d{1,2}$' THEN least((p_data->>'rating')::int,10) ELSE NULL END END,
    CASE WHEN v_dnp THEN NULL ELSE left(coalesce(p_data->>'highlights_url',''), 300) END,
    CASE WHEN v_dnp THEN NULL ELSE left(coalesce(p_data->>'position_played',''), 40) END,
    v_dnp,
    CASE WHEN v_dnp OR (p_data->>'had_injury') NOT IN ('true','false') THEN NULL
         ELSE (p_data->>'had_injury')::boolean END,
    CASE WHEN v_dnp THEN NULL ELSE left(coalesce(p_data->>'injury_notes',''), 1000) END
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_player_report(uuid, jsonb) TO anon, authenticated;
