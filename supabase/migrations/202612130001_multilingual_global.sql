-- Enable multilingual & multinational support across profiles and user_languages

-- 1. Remove the regional country default so new users can choose any country
alter table public.profiles
  alter column country set default '';

-- 2. Lift the 3-language restriction on public.user_languages so users can add any language
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.user_languages'::regclass
      and contype = 'c'
  loop
    execute format('alter table public.user_languages drop constraint if exists %I', c_name);
  end loop;
end $$;

alter table public.user_languages
  add constraint user_languages_language_length_check
  check (char_length(trim(language)) between 2 and 40);
