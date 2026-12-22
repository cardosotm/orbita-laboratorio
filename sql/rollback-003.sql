-- Reverte apenas a leitura. Mantém as tabelas e a sincronização.
begin;
do $rollback$
declare
  original text := pg_get_functiondef('public.orbita_demo(text,jsonb)'::regprocedure);
  legacy constant text := $q$jsonb_build_object('revision',revision,'state',data) from orbita.inventory$q$;
  relational constant text := $q$jsonb_build_object('revision',revision,'state',orbita_v2.snapshot()) from orbita_v2.metadata$q$;
begin
  if position(legacy in original)=0 then
    if array_length(string_to_array(original,relational),1) is distinct from 2 then
      raise exception 'Versão da função incompatível';
    end if;
    execute replace(original,relational,legacy);
  end if;
end $rollback$;
commit;
