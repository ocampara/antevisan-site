-- Provisioned on the authorized Cockpit e Antevisan System project.
-- Replace __SHA256_OF_DEDICATED_TOKEN__ only with its hash (never the token).
begin;
create table if not exists public.club_checkout_orders (
 id uuid primary key, amount integer not null check (amount in (39700,49700,59700,69700,79700,99700)),
 status text not null default 'creating' check(status in ('creating','pending','paid','refunded','cancelled')),
 buyer_name text not null check(length(buyer_name) between 2 and 100),buyer_email text not null check(length(buyer_email)<=150),buyer_phone text not null check(length(buyer_phone)<=16),
 payment_url text,transaction_nsu text unique,invoice_slug text,paid_amount integer,capture_method text,installments integer,
 created_at timestamptz not null default now(),paid_at timestamptz
);
alter table public.club_checkout_orders enable row level security;
revoke all on public.club_checkout_orders from anon,authenticated,public;
create or replace function public.club_checkout_rpc(p_secret text,p_action text,p_id uuid,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare row_data public.club_checkout_orders%rowtype;
begin
 if p_secret is null or encode(sha256(convert_to(p_secret,'UTF8')),'hex') <> '__SHA256_OF_DEDICATED_TOKEN__' then raise exception 'not authorized' using errcode='42501'; end if;
 if p_action='create' then
 insert into public.club_checkout_orders(id,amount,buyer_name,buyer_email,buyer_phone) values(p_id,(p_data->>'amount')::integer,p_data->>'buyer_name',p_data->>'buyer_email',p_data->>'buyer_phone') on conflict(id) do nothing returning * into row_data;
 return jsonb_build_object('created',found,'order',case when found then to_jsonb(row_data) else null end);
 elsif p_action='get' then select * into row_data from public.club_checkout_orders where id=p_id; return case when found then to_jsonb(row_data) else null end;
 elsif p_action='set_link' then update public.club_checkout_orders set status='pending',payment_url=p_data->>'payment_url' where id=p_id and status='creating' returning * into row_data;
 return case when found then to_jsonb(row_data) else null end;
 elsif p_action='mark_paid' then update public.club_checkout_orders set status='paid',transaction_nsu=p_data->>'transaction_nsu',invoice_slug=p_data->>'invoice_slug',paid_amount=(p_data->>'paid_amount')::integer,capture_method=p_data->>'capture_method',installments=(p_data->>'installments')::integer,paid_at=now() where id=p_id and status='pending' and (p_data->>'paid_amount')::integer>=amount returning * into row_data;
 return case when found then to_jsonb(row_data) else null end;
 else raise exception 'invalid action' using errcode='22023';end if;
end;$$;
revoke all on function public.club_checkout_rpc(text,text,uuid,jsonb) from public,authenticated,anon;
grant execute on function public.club_checkout_rpc(text,text,uuid,jsonb) to anon;
commit;
