-- Etapa 3. Executar depois da 002 no projeto orbita-laboratorio.
begin;
set local lock_timeout='5s';
lock table orbita.inventory in share row exclusive mode;
do $migration$
declare
  original text := pg_get_functiondef('public.orbita_demo(text,jsonb)'::regprocedure);
  legacy constant text := $q$jsonb_build_object('revision',revision,'state',data) from orbita.inventory$q$;
  relational constant text := $q$jsonb_build_object('revision',revision,'state',orbita_v2.snapshot()) from orbita_v2.metadata$q$;
begin
  if not exists (
    select 1 from orbita.inventory i join orbita_v2.metadata m using(singleton)
    where i.revision=m.revision and i.data=orbita_v2.snapshot()
  ) or not exists (
    select 1 from pg_trigger where tgrelid='orbita.inventory'::regclass
    and tgname='mirror_inventory' and tgenabled in ('O','A')
    and tgfoid='orbita_v2.mirror()'::regprocedure
  ) then
    raise exception 'Sincronização não confirmada. Leitura mantida sem alteração.';
  end if;
  -- Preserve login, access controls, writes and existing grants.
  if position(relational in original)=0 then
    if array_length(string_to_array(original,legacy),1) is distinct from 2 then
      raise exception 'Versão da função incompatível';
    end if;
    execute replace(original,legacy,relational);
  end if;
  if position(relational in pg_get_functiondef('public.orbita_demo(text,jsonb)'::regprocedure))=0 then
    raise exception 'Falha na ativação';
  end if;
end $migration$;
commit;

select m.revision, position('orbita_v2.snapshot()' in pg_get_functiondef(
 'public.orbita_demo(text,jsonb)'::regprocedure))>0 as leitura_relacional,
 i.data=orbita_v2.snapshot() and i.revision=m.revision as dados_identicos,
 (select count(*) from orbita_v2.events) as eventos
from orbita.inventory i join orbita_v2.metadata m using(singleton);
