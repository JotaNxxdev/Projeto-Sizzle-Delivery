-- Correções encontradas numa varredura de QA/segurança em dez/2026 — ver
-- auditoria do Supabase (Advisors: security + performance). Aplicado direto
-- em produção via MCP do Supabase; este arquivo só espelha o que já rodou
-- lá, pra manter o histórico de schema em dia no repositório.

-- 1. Fecha o search_path mutável do gatilho de updated_at dos pedidos.
create or replace function public.set_orders_updated_at()
returns trigger
language plpgsql
set search_path = 'public'
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

-- 2. Tira o acesso direto via API (/rest/v1/rpc/handle_new_user) da função
--    de gatilho de novo usuário — ela só deve rodar dentro do próprio
--    gatilho de criação de conta, nunca ser chamada à toa. Precisa revogar
--    de PUBLIC (não só anon/authenticated): a concessão original é pra
--    PUBLIC, e anon/authenticated herdam dali.
revoke execute on function public.handle_new_user() from public;

-- 3. Reescreve as políticas de restaurant_promotions: antes tinha 2
--    políticas de SELECT se sobrepondo (ineficiente, "multiple permissive
--    policies") e usava auth.uid() avaliado linha a linha (lento em
--    escala) — agora é uma política por comando, com (select auth.uid())
--    avaliado uma vez só por consulta.
drop policy if exists "Qualquer um lê destaques ativos e no período" on restaurant_promotions;
drop policy if exists "Dono gerencia os próprios destaques" on restaurant_promotions;

create policy "Leitura: destaques ativos no período ou do próprio dono"
  on restaurant_promotions for select
  using (
    (status = 'active' and (starts_at is null or starts_at <= now()) and (expires_at is null or expires_at >= now()))
    or restaurant_id in (select id from restaurants where owner_id = (select auth.uid()))
  );

create policy "Criação: só o dono do restaurante"
  on restaurant_promotions for insert
  with check (restaurant_id in (select id from restaurants where owner_id = (select auth.uid())));

create policy "Atualização: só o dono do restaurante"
  on restaurant_promotions for update
  using (restaurant_id in (select id from restaurants where owner_id = (select auth.uid())))
  with check (restaurant_id in (select id from restaurants where owner_id = (select auth.uid())));

create policy "Exclusão: só o dono do restaurante"
  on restaurant_promotions for delete
  using (restaurant_id in (select id from restaurants where owner_id = (select auth.uid())));

-- 4. Índices que faltavam em chaves estrangeiras.
create index if not exists idx_audit_logs_user_id on audit_logs(user_id);
create index if not exists idx_coupon_redemptions_order_id on coupon_redemptions(order_id);
create index if not exists idx_favorites_restaurant_id on favorites(restaurant_id);
create index if not exists idx_profiles_restaurant_id on profiles(restaurant_id);
create index if not exists idx_reviews_user_id on reviews(user_id);

-- Nota: não incluído aqui (eram dados, não schema, já corrigidos direto em
-- produção): zerar avatar_url/image_url de 3 linhas que guardavam imagem
-- inteira em base64 (bug antigo, de antes de existir o upload real pra
-- Storage — ver lib/image-url.ts), e rebaixar de volta a 'customer' uma
-- conta de teste que tinha ficado como 'admin' de uma varredura de
-- segurança anterior.
