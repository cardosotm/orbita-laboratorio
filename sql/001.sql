begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists orbita;
revoke all on schema orbita from public,anon,authenticated;
create table if not exists orbita.inventory(singleton boolean primary key check(singleton),revision bigint not null,data jsonb not null);
create table if not exists orbita.people(
 id text primary key, username text unique not null,name text not null,
 role text not null check(role in ('admin','manager','operator')),
 lab integer, active boolean not null default true, hash text not null,
 check((role='admin' and lab is null) or (role<>'admin' and lab is not null and lab in(0,1)))
);
create table if not exists orbita.sessions(token text primary key,person text references orbita.people,expires timestamptz not null);
create table if not exists orbita.attempts(login text primary key,n int not null,until_at timestamptz not null);
create table if not exists orbita.reads(person text references orbita.people,item text,primary key(person,item));
create table if not exists orbita.audit(actor text,description text,created timestamptz default now());
create or replace function public.orbita_demo(op text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u orbita.people;
 seed_user jsonb;
 tries integer;
 target text;
 pass text:=p->>'password';
 token_key text:=p->>'token';
 response jsonb;
begin
 if op='seed' then
  insert into orbita.inventory values(true,(p->>'revision')::bigint,p->'state');
  for seed_user in select value from jsonb_array_elements(p->'accounts') loop
   if length(seed_user->>'password')<12 then raise exception 'senha'; end if;
   insert into orbita.people(id,username,name,role,lab,hash)
   values(seed_user->>'id',seed_user->>'username',seed_user->>'name',seed_user->>'role',(seed_user->>'lab')::integer,extensions.crypt(seed_user->>'password',extensions.gen_salt('bf',12)));
  end loop;
  return '{"ok":true}';
 end if;
 if op='login' then
  delete from orbita.attempts where until_at<=now();
  delete from orbita.sessions where expires<=now();
  insert into orbita.attempts as a values(lower(p->>'username'),1,now()+interval '15 minutes')
   on conflict(login) do update set n=a.n+1 returning n into tries;
  if tries>5 then return '{"status":429}'; end if;
  select * into u from orbita.people where username=lower(p->>'username') and active for share;
  if u.id is null or pass is null or extensions.crypt(pass,u.hash)<>u.hash then return '{"status":401}'; end if;
  insert into orbita.sessions values(token_key,u.id,now()+interval '8 hours');
  delete from orbita.attempts where login=u.username;
 elsif op='logout' then
  delete from orbita.sessions where token=token_key;
  return '{"ok":true}';
 else
  if op='manage' then lock table orbita.people in share row exclusive mode; end if;
  select a.* into u from orbita.people a join orbita.sessions s on s.person=a.id
   where s.token=token_key and s.expires>now() and a.active for share of a;
  if u.id is null then return '{"status":401}'; end if;
 end if;
 response=jsonb_build_object('user',(to_jsonb(u)-'hash')||jsonb_build_object('active',1));
 if op in ('login','me') then return response; end if;
 if op='load' then
  return response||(select jsonb_build_object('revision',revision,'state',data) from orbita.inventory);
 elsif op='save' then
  if p->>'uid'<>u.id then return '{"status":403}'; end if;
  if p->>'manager' is not null and not exists(select 1 from orbita.people where id=p->>'manager' and active and (role='admin' or (role='manager' and lab=(p->>'lab')::int))) then return '{"status":409}'; end if;
  update orbita.inventory set data=p->'state',revision=revision+1 where revision=(p->>'revision')::bigint;
  if not found then return '{"status":409}'; end if;
  return '{"ok":true}';
 elsif op='read' then
  insert into orbita.reads select u.id,jsonb_array_elements_text(p->'mark') on conflict do nothing;
  return jsonb_build_object('ids',(select jsonb_agg(item) from orbita.reads where person=u.id));
 elsif op='password' then
  if extensions.crypt(p->>'current',u.hash) is distinct from u.hash or length(pass)<12 then return '{"status":400}'; end if;
  update orbita.people set hash=extensions.crypt(pass,extensions.gen_salt('bf',12)) where id=u.id;
  delete from orbita.sessions where person=u.id;
  return '{"ok":true}';
 end if;
 if u.role<>'admin' then return '{"status":403}'; end if;
 if op='users' then
  return jsonb_build_object('users',(select jsonb_agg((to_jsonb(a)-'hash')||jsonb_build_object('active',active::int) order by name) from orbita.people a),
   'audit',(select jsonb_agg(x) from (select * from orbita.audit order by created desc limit 50)x));
 elsif op='manage' then
  target=coalesce(p->>'id',gen_random_uuid()::text);
  if target=u.id and (p->>'role'<>'admin' or not (p->>'active')::boolean) then return '{"status":403}';end if;
  if coalesce(pass,'')<>'' and length(pass)<12 then return '{"status":400}';end if;
  if p->>'id' is null then
   if coalesce(length(pass),0)<12 then return '{"status":400}';end if;
   insert into orbita.people values(target,lower(p->>'username'),p->>'name',p->>'role',(p->>'lab')::int,(p->>'active')::boolean,extensions.crypt(pass,extensions.gen_salt('bf',12)));
  else
   update orbita.people set username=lower(p->>'username'),name=p->>'name',role=p->>'role',lab=(p->>'lab')::int,active=(p->>'active')::boolean,
   hash=case when coalesce(pass,'')='' then hash else extensions.crypt(pass,extensions.gen_salt('bf',12)) end where id=target;
   if not found then return '{"status":400}'; end if;
  end if;
  delete from orbita.sessions where person=target;
  insert into orbita.audit(actor,description) values(u.username,'Acesso atualizado · '||(p->>'name')||' · '||(p->>'role'));
  return '{"ok":true}';
 end if;
 return '{"status":400}';
exception when unique_violation then return '{"status":409}';
end;
$$;
revoke all on function public.orbita_demo(text,jsonb) from public,anon,authenticated;
grant execute on function public.orbita_demo(text,jsonb) to service_role;
commit;

