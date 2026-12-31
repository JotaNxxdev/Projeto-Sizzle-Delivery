-- Endurecimento do relatório de segurança de 31/12/2026 (M2, M4, B1, B2, B5).
-- Aditivo: o código antigo continua funcionando com isto aplicado.

-- B1: só os status que existem de verdade no fluxo do pedido.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('Pendente', 'Em Preparação', 'Saiu para entrega', 'Entregue', 'Recusado', 'Cancelado'));

-- B5: o site só precisa saber SE a loja conectou o Mercado Pago. Assim a
-- vitrine não traz mais o token inteiro pra memória do servidor.
alter table public.restaurants add column if not exists mp_connected boolean
  generated always as (mp_access_token is not null) stored;

-- M2: confere os limites e grava o uso do cupom numa operação só. A trava na
-- linha do cupom faz dois pedidos simultâneos entrarem em fila.
create or replace function public.redeem_coupon(p_coupon_id uuid, p_order_id uuid, p_user_id uuid, p_discount numeric)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_limit int;
  v_limit_per_customer int;
begin
  select usage_limit, usage_limit_per_customer into v_limit, v_limit_per_customer
  from public.coupons where id = p_coupon_id and active
  for update;
  if not found then return false; end if;

  if v_limit is not null
     and (select count(*) from public.coupon_redemptions where coupon_id = p_coupon_id) >= v_limit then
    return false;
  end if;

  if p_user_id is not null and v_limit_per_customer is not null
     and (select count(*) from public.coupon_redemptions where coupon_id = p_coupon_id and user_id = p_user_id) >= v_limit_per_customer then
    return false;
  end if;

  insert into public.coupon_redemptions (coupon_id, order_id, user_id, discount_applied)
  values (p_coupon_id, p_order_id, p_user_id, p_discount);
  return true;
end;
$$;

-- B2: contador por janela de tempo, sem depender de serviço pago.
create table if not exists public.rate_limits (
  key text primary key,
  hits int not null default 1,
  window_start timestamptz not null default now()
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- true = pode seguir; false = passou do limite nesta janela.
create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_hits int;
begin
  insert into public.rate_limits as r (key) values (p_key)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;

  -- Faxina ocasional, pra tabela não crescer pra sempre.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;

  return v_hits <= p_max;
end;
$$;

-- Funções nascem executáveis por qualquer um: só o servidor precisa delas.
revoke execute on function public.redeem_coupon(uuid, uuid, uuid, numeric) from public, anon, authenticated;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.redeem_coupon(uuid, uuid, uuid, numeric) to service_role;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;

-- M4: o próprio armazenamento também recusa arquivo grande ou que não é foto.
update storage.buckets
set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'images';

NOTIFY pgrst, 'reload schema';
