-- referee / matchday per fixture: public read, refreshed by the same 2-minute tick
create table if not exists public.fd_match_info (
  slug text primary key,
  referee text,
  referee_nationality text,
  referee_source text,
  matchday int,
  stage text,
  kickoff timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.fd_match_info enable row level security;
drop policy if exists fd_match_info_public_read on public.fd_match_info;
create policy fd_match_info_public_read on public.fd_match_info for select using (true);
grant select on public.fd_match_info to anon, authenticated;

create table if not exists public.fd_team_names (
  name_norm text primary key,
  slug text not null
);
insert into public.fd_team_names (name_norm, slug) values
  ('07 elversberg', 'elversberg'),
  ('1 koln', 'fc-koln'),
  ('1 mainz 05', 'mainz'),
  ('1 union berlin', 'union-berlin'),
  ('1899 hoffenheim', 'hoffenheim'),
  ('acad viseu', 'academico-viseu'),
  ('academico viseu', 'academico-viseu'),
  ('acf fiorentina', 'fiorentina'),
  ('ado den haag', 'den-haag'),
  ('aj auxerre', 'auxerre'),
  ('ajax', 'ajax'),
  ('alaves', 'alaves'),
  ('alverca', 'alverca'),
  ('amadora', 'estrela'),
  ('angers', 'angers'),
  ('angers sco', 'angers'),
  ('arouca', 'arouca'),
  ('arsenal', 'arsenal'),
  ('aston villa', 'aston-villa'),
  ('atalanta', 'atalanta'),
  ('atalanta bc', 'atalanta'),
  ('ath bilbao', 'ath-bilbao'),
  ('ath madrid', 'ath-madrid'),
  ('athletic', 'ath-bilbao'),
  ('atleti', 'ath-madrid'),
  ('atletico madrid', 'ath-madrid'),
  ('augsburg', 'augsburg'),
  ('auxerre', 'auxerre'),
  ('az', 'az-alkmaar'),
  ('az alkmaar', 'az-alkmaar'),
  ('barca', 'barcelona'),
  ('barcelona', 'barcelona'),
  ('bayer 04 leverkusen', 'leverkusen'),
  ('bayern', 'bayern-munich'),
  ('bayern munchen', 'bayern-munich'),
  ('bayern munich', 'bayern-munich'),
  ('benfica', 'benfica'),
  ('betis', 'betis'),
  ('birmingham', 'birmingham'),
  ('birmingham city', 'birmingham'),
  ('blackburn', 'blackburn'),
  ('blackburn rovers', 'blackburn'),
  ('bologna', 'bologna'),
  ('bologna 1909', 'bologna'),
  ('bolton', 'bolton'),
  ('bolton wanderers', 'bolton'),
  ('borussia dortmund', 'dortmund'),
  ('borussia monchengladbach', 'mgladbach'),
  ('bournemouth', 'bournemouth'),
  ('braga', 'sp-braga'),
  ('bremen', 'werder-bremen'),
  ('brentford', 'brentford'),
  ('brest', 'brest'),
  ('brighton', 'brighton'),
  ('brighton and hove albion', 'brighton'),
  ('brighton hove', 'brighton'),
  ('bristol city', 'bristol-city'),
  ('burnley', 'burnley'),
  ('ca osasuna', 'osasuna'),
  ('cagliari', 'cagliari'),
  ('cambuur', 'cambuur'),
  ('cambuur leeuwarden', 'cambuur'),
  ('cardiff', 'cardiff'),
  ('cardiff city', 'cardiff'),
  ('casa pia', 'casa-pia'),
  ('celta', 'celta'),
  ('charlton', 'charlton'),
  ('charlton athletic', 'charlton'),
  ('chelsea', 'chelsea'),
  ('como', 'como'),
  ('como 1907', 'como'),
  ('coventry', 'coventry'),
  ('coventry city', 'coventry'),
  ('crystal palace', 'crystal-palace'),
  ('cs maritimo', 'maritimo'),
  ('den haag', 'den-haag'),
  ('deportivo', 'la-coruna'),
  ('deportivo alaves', 'alaves'),
  ('derby', 'derby'),
  ('derby county', 'derby'),
  ('dortmund', 'dortmund'),
  ('ein frankfurt', 'ein-frankfurt'),
  ('eintracht frankfurt', 'ein-frankfurt'),
  ('elche', 'elche'),
  ('elversberg', 'elversberg'),
  ('es troyes', 'troyes'),
  ('espanol', 'espanol'),
  ('espanyol', 'espanol'),
  ('estoril', 'estoril'),
  ('estoril praia', 'estoril'),
  ('estrela', 'estrela'),
  ('estrela da amadora', 'estrela'),
  ('everton', 'everton'),
  ('excelsior', 'excelsior'),
  ('famalicao', 'famalicao'),
  ('feyenoord', 'feyenoord'),
  ('feyenoord rotterdam', 'feyenoord'),
  ('fiorentina', 'fiorentina'),
  ('for sittard', 'for-sittard'),
  ('fortuna sittard', 'for-sittard'),
  ('frankfurt', 'ein-frankfurt'),
  ('freiburg', 'freiburg'),
  ('frosinone', 'frosinone'),
  ('fulham', 'fulham'),
  ('gd estoril praia', 'estoril'),
  ('genoa', 'genoa'),
  ('genoa cfc', 'genoa'),
  ('getafe', 'getafe'),
  ('gil vicente', 'gil-vicente'),
  ('go ahead', 'go-ahead-eagles'),
  ('go ahead eagles', 'go-ahead-eagles'),
  ('groningen', 'groningen'),
  ('guimaraes', 'guimaraes'),
  ('hamburg', 'hamburg'),
  ('hamburger', 'hamburg'),
  ('heerenveen', 'heerenveen'),
  ('hoffenheim', 'hoffenheim'),
  ('hsv', 'hamburg'),
  ('hull', 'hull'),
  ('hull city', 'hull'),
  ('inter', 'inter'),
  ('internazionale milano', 'inter'),
  ('ipswich', 'ipswich'),
  ('ipswich town', 'ipswich'),
  ('juventus', 'juventus'),
  ('koln', 'fc-koln'),
  ('la coruna', 'la-coruna'),
  ('lazio', 'lazio'),
  ('le havre', 'le-havre'),
  ('le mans', 'le-mans'),
  ('lecce', 'lecce'),
  ('leeds', 'leeds'),
  ('leeds united', 'leeds'),
  ('lens', 'lens'),
  ('levante', 'levante'),
  ('levante ud', 'levante'),
  ('leverkusen', 'leverkusen'),
  ('lille', 'lille'),
  ('lille osc', 'lille'),
  ('lincoln', 'lincoln'),
  ('lincoln city', 'lincoln'),
  ('liverpool', 'liverpool'),
  ('lorient', 'lorient'),
  ('lyon', 'lyon'),
  ('m gladbach', 'mgladbach'),
  ('mainz', 'mainz'),
  ('malaga', 'malaga'),
  ('man city', 'man-city'),
  ('man united', 'man-united'),
  ('manchester city', 'man-city'),
  ('manchester united', 'man-united'),
  ('maritimo', 'maritimo'),
  ('marseille', 'marseille'),
  ('middlesbrough', 'middlesbrough'),
  ('milan', 'milan'),
  ('millwall', 'millwall'),
  ('monaco', 'monaco'),
  ('monza', 'monza'),
  ('moreirense', 'moreirense'),
  ('nacional', 'nacional'),
  ('napoli', 'napoli'),
  ('nec', 'nijmegen'),
  ('newcastle', 'newcastle'),
  ('newcastle united', 'newcastle'),
  ('nice', 'nice'),
  ('nijmegen', 'nijmegen'),
  ('norwich', 'norwich'),
  ('norwich city', 'norwich'),
  ('nott m forest', 'nottm-forest'),
  ('nottingham', 'nottm-forest'),
  ('nottingham forest', 'nottm-forest'),
  ('ogc nice', 'nice'),
  ('olympique lyon', 'lyon'),
  ('olympique lyonnais', 'lyon'),
  ('olympique marseille', 'marseille'),
  ('osasuna', 'osasuna'),
  ('paderborn', 'paderborn'),
  ('paderborn 07', 'paderborn'),
  ('paris', 'paris-fc'),
  ('paris saint germain', 'paris-sg'),
  ('paris sg', 'paris-sg'),
  ('parma', 'parma'),
  ('parma 1913', 'parma'),
  ('pec zwolle', 'zwolle'),
  ('porto', 'porto'),
  ('portsmouth', 'portsmouth'),
  ('preston', 'preston'),
  ('preston ne', 'preston'),
  ('preston north end', 'preston'),
  ('psg', 'paris-sg'),
  ('psv', 'psv-eindhoven'),
  ('psv eindhoven', 'psv-eindhoven'),
  ('qpr', 'qpr'),
  ('queens park rangers', 'qpr'),
  ('racing lens', 'lens'),
  ('rayo vallecano', 'vallecano'),
  ('rayo vallecano madrid', 'vallecano'),
  ('rb leipzig', 'rb-leipzig'),
  ('rc celta vigo', 'celta'),
  ('rc deportivo la coruna', 'la-coruna'),
  ('rc lens', 'lens'),
  ('rc strasbourg alsace', 'strasbourg'),
  ('rcd espanyol barcelona', 'espanol'),
  ('real betis', 'betis'),
  ('real betis balompie', 'betis'),
  ('real madrid', 'real-madrid'),
  ('real racing santander', 'santander'),
  ('real sociedad', 'sociedad'),
  ('real sociedad futbol', 'sociedad'),
  ('rennes', 'rennes'),
  ('rio ave', 'rio-ave'),
  ('roma', 'roma'),
  ('santa clara', 'santa-clara'),
  ('santander', 'santander'),
  ('sassuolo', 'sassuolo'),
  ('sbv excelsior', 'excelsior'),
  ('schalke', 'schalke-04'),
  ('schalke 04', 'schalke-04'),
  ('sevilla', 'sevilla'),
  ('sheffield united', 'sheffield-united'),
  ('sheffield utd', 'sheffield-united'),
  ('sittard', 'for-sittard'),
  ('sl benfica', 'benfica'),
  ('sociedad', 'sociedad'),
  ('southampton', 'southampton'),
  ('sp braga', 'sp-braga'),
  ('sp lisbon', 'sp-lisbon'),
  ('sparta', 'sparta-rotterdam'),
  ('sparta rotterdam', 'sparta-rotterdam'),
  ('sport lisboa e benfica', 'benfica'),
  ('sporting braga', 'sp-braga'),
  ('sporting cp', 'sp-lisbon'),
  ('sporting portugal', 'sp-lisbon'),
  ('ssc napoli', 'napoli'),
  ('stade brestois 29', 'brest'),
  ('stade rennais', 'rennes'),
  ('stade rennais 1901', 'rennes'),
  ('stoke', 'stoke'),
  ('stoke city', 'stoke'),
  ('strasbourg', 'strasbourg'),
  ('stuttgart', 'stuttgart'),
  ('sunderland', 'sunderland'),
  ('swansea', 'swansea'),
  ('swansea city', 'swansea'),
  ('telstar', 'telstar'),
  ('telstar 1963', 'telstar'),
  ('torino', 'torino'),
  ('tottenham', 'tottenham'),
  ('tottenham hotspur', 'tottenham'),
  ('toulouse', 'toulouse'),
  ('troyes', 'troyes'),
  ('twente', 'twente'),
  ('twente 65', 'twente'),
  ('udinese', 'udinese'),
  ('union berlin', 'union-berlin'),
  ('utrecht', 'utrecht'),
  ('valencia', 'valencia'),
  ('vallecano', 'vallecano'),
  ('venezia', 'venezia'),
  ('villarreal', 'villarreal'),
  ('vitoria', 'guimaraes'),
  ('watford', 'watford'),
  ('werder bremen', 'werder-bremen'),
  ('west brom', 'west-brom'),
  ('west bromwich albion', 'west-brom'),
  ('west ham', 'west-ham'),
  ('west ham united', 'west-ham'),
  ('willem ii', 'willem-ii'),
  ('willem ii tilburg', 'willem-ii'),
  ('wolverhampton', 'wolves'),
  ('wolverhampton wanderers', 'wolves'),
  ('wolves', 'wolves'),
  ('wrexham', 'wrexham'),
  ('zwolle', 'zwolle')
on conflict (name_norm) do nothing;
grant select on public.fd_team_names to anon, authenticated;

create or replace function public.fd_norm(s text) returns text
language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(lower(coalesce(s, '')), '&', ' and ', 'g'), '[^a-z0-9]+', ' ', 'g'))
$$;

alter table public.fd_state add column if not exists csv_req bigint;

create or replace function public.fd_tick()
returns text language plpgsql security definer set search_path = public as $fn$
declare
  tok text; req bigint; body jsonb; m jsonb; n int := 0; cur bigint;
  csvreq bigint; csvbody text; line text; f text[]; hslug text; aslug text;
  ref text; d date; slugkey text; k int := 0;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'football_data_token' limit 1;
  if tok is null then return 'no token'; end if;

  -- football-data.org: store the answer to the previous request
  select req_id into cur from public.fd_state where id = 1;
  if cur is not null then
    select content::jsonb into body from net._http_response where id = cur;
    if body is not null then
      for m in select * from jsonb_array_elements(coalesce(body->'matches', '[]'::jsonb)) loop
        insert into public.fd_scores (slug, match_id, status, minute, home, away, utc_date, comp, src_updated, updated_at)
        select h.slug || '-' || a.slug || '-' || left(m->>'utcDate', 10),
               (m->>'id')::bigint, m->>'status', nullif(m->>'minute', '')::int,
               nullif(m#>>'{score,fullTime,home}', '')::int, nullif(m#>>'{score,fullTime,away}', '')::int,
               (m->>'utcDate')::timestamptz, m#>>'{competition,code}',
               nullif(m->>'lastUpdated', '')::timestamptz, now()
        from public.fd_teams h, public.fd_teams a
        where h.id = (m#>>'{homeTeam,id}')::bigint and a.id = (m#>>'{awayTeam,id}')::bigint
        on conflict (slug) do update
          set status = excluded.status, minute = excluded.minute, home = excluded.home,
              away = excluded.away, utc_date = excluded.utc_date, src_updated = excluded.src_updated,
              updated_at = now()
          where coalesce(excluded.src_updated, now()) > coalesce(public.fd_scores.src_updated, 'epoch'::timestamptz)
            and not (public.fd_scores.status in ('IN_PLAY', 'PAUSED', 'FINISHED')
                     and excluded.status in ('TIMED', 'SCHEDULED'));

        insert into public.fd_match_info (slug, referee, referee_nationality, referee_source, matchday, stage, kickoff, updated_at)
        select h.slug || '-' || a.slug || '-' || left(m->>'utcDate', 10),
               nullif(m#>>'{referees,0,name}', ''),
               nullif(m#>>'{referees,0,nationality}', ''),
               case when nullif(m#>>'{referees,0,name}', '') is not null then 'football-data.org' end,
               nullif(m->>'matchday', '')::int,
               m->>'stage',
               (m->>'utcDate')::timestamptz,
               now()
        from public.fd_teams h, public.fd_teams a
        where h.id = (m#>>'{homeTeam,id}')::bigint and a.id = (m#>>'{awayTeam,id}')::bigint
        on conflict (slug) do update
          set referee = coalesce(excluded.referee, public.fd_match_info.referee),
              referee_nationality = coalesce(excluded.referee_nationality, public.fd_match_info.referee_nationality),
              referee_source = coalesce(excluded.referee_source, public.fd_match_info.referee_source),
              matchday = coalesce(excluded.matchday, public.fd_match_info.matchday),
              stage = coalesce(excluded.stage, public.fd_match_info.stage),
              kickoff = coalesce(excluded.kickoff, public.fd_match_info.kickoff),
              updated_at = now();
        n := n + 1;
      end loop;
      update public.fd_state set req_id = null where id = 1;
    end if;
  end if;

  -- football-data.co.uk fixtures.csv: pre-announced referees for English and Scottish fixtures
  select csv_req into csvreq from public.fd_state where id = 1;
  if csvreq is not null then
    select content into csvbody from net._http_response where id = csvreq;
    if csvbody is not null then
      for line in select unnest(string_to_array(csvbody, E'\n')) loop
        f := string_to_array(replace(line, E'\r', ''), ',');
        if array_length(f, 1) < 6 then continue; end if;
        if f[1] like '%Div' or f[2] = 'Date' then continue; end if;
        begin
          d := to_date(f[2], 'DD/MM/YYYY');
        exception when others then continue; end;
        ref := btrim(f[6]);
        if ref = '' then continue; end if;
        hslug := (select slug from public.fd_team_names where name_norm = public.fd_norm(f[4]));
        aslug := (select slug from public.fd_team_names where name_norm = public.fd_norm(f[5]));
        if hslug is null or aslug is null then continue; end if;
        slugkey := hslug || '-' || aslug || '-' || to_char(d, 'YYYY-MM-DD');
        -- fixtures.csv carries no kickoff time, so publish the referee only
        insert into public.fd_match_info (slug, referee, referee_source, updated_at)
        values (slugkey, ref, 'football-data.co.uk', now())
        on conflict (slug) do update
          set referee = excluded.referee, referee_source = 'football-data.co.uk', updated_at = now()
          where public.fd_match_info.referee is null;
        k := k + 1;
      end loop;
      update public.fd_state set csv_req = null where id = 1;
    end if;
  end if;

  req := net.http_get(
    url := format('https://api.football-data.org/v4/matches?dateFrom=%s&dateTo=%s',
                  to_char((now() at time zone 'utc')::date - 1, 'YYYY-MM-DD'),
                  to_char((now() at time zone 'utc')::date + 2, 'YYYY-MM-DD')),
    headers := jsonb_build_object('X-Auth-Token', tok),
    timeout_milliseconds := 8000);
  update public.fd_state set req_id = req, fired_at = now() where id = 1;

  csvreq := net.http_get(url := 'https://www.football-data.co.uk/fixtures.csv', timeout_milliseconds := 8000);
  update public.fd_state set csv_req = csvreq where id = 1;

  return 'scores ' || n || ', csv refs ' || k;
end $fn$;

-- clear the midnight kickoffs written by the first version of the csv path
update public.fd_match_info set kickoff = null
 where referee_source = 'football-data.co.uk' and kickoff = date_trunc('day', kickoff);

select public.fd_tick() as tick;
