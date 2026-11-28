-- Articles are written in English now, and their categories use English
-- slugs. Rows saved under the old Malay slugs move to the new ones.

update public.articles set category = case category
  when 'emas' then 'gold'
  when 'matawang' then 'currencies'
  when 'ekonomi' then 'economy'
  when 'bank-pusat' then 'central-banks'
  when 'geopolitik' then 'geopolitics'
  when 'dagangan' then 'trade'
  when 'tenaga' then 'energy'
  else category
end
where category in ('emas', 'matawang', 'ekonomi', 'bank-pusat', 'geopolitik', 'dagangan', 'tenaga');

comment on table public.articles is 'News write-ups in English for Mastery Signal members, drafted by Claude from a wire story, with an AI illustration. Draft until Asri publishes.';
