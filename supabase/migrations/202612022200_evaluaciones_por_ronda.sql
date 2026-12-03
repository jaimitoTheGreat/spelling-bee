alter table public.evaluaciones
  add column if not exists ronda_actual integer;

update public.evaluaciones
set ronda_actual = coalesce(ronda_actual, 1)
where ronda_actual is null;

alter table public.evaluaciones
  alter column ronda_actual set not null,
  alter column ronda_actual set default 1;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'evaluaciones_juez_palabra_key'
      and conrelid = 'public.evaluaciones'::regclass
  ) then
    alter table public.evaluaciones
      add constraint evaluaciones_juez_palabra_key
      unique (juez_id, palabra_id);
  end if;
end;
$$;

create index if not exists evaluaciones_torneo_ronda_idx
  on public.evaluaciones (torneo_id, ronda_actual);
