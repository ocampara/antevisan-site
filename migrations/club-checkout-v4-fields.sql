begin;
alter table public.club_checkout_orders add column if not exists buyer_instagram text check (buyer_instagram is null or length(buyer_instagram)<=31);
alter table public.club_checkout_orders add column if not exists preferred_method text check (preferred_method is null or preferred_method in ('pix','credit_card'));
do $upgrade$
declare olddef text; newdef text;
begin
 select pg_get_functiondef('public.club_checkout_rpc(text,text,uuid,jsonb)'::regprocedure) into olddef;
 newdef := replace(olddef, 'id,amount,buyer_name,buyer_email,buyer_phone) values(p_id,(p_data->>''amount'')::integer,p_data->>''buyer_name'',p_data->>''buyer_email'',p_data->>''buyer_phone'')', 'id,amount,buyer_name,buyer_email,buyer_phone,buyer_instagram,preferred_method) values(p_id,(p_data->>''amount'')::integer,p_data->>''buyer_name'',p_data->>''buyer_email'',p_data->>''buyer_phone'',p_data->>''buyer_instagram'',p_data->>''preferred_method'')');
 if newdef=olddef then raise exception 'RPC unchanged: verify the existing definition before upgrading'; end if;
 execute newdef;
end $upgrade$;
revoke all on public.club_checkout_orders from anon, authenticated, public;
commit;
