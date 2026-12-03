alter table public.vocabulario
  drop constraint if exists vocabulario_palabra_key;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'vocabulario_torneo_palabra_key'
      and conrelid = 'public.vocabulario'::regclass
  ) then
    alter table public.vocabulario
      add constraint vocabulario_torneo_palabra_key
      unique (torneo_id, palabra);
  end if;
end;
$$;