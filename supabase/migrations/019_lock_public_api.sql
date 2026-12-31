-- Fecha o acesso direto do navegador às tabelas (relatório de segurança de
-- 31/12/2026, achados C1 e C2).
--
-- O site e o bot só falam com o banco pelo servidor, com a service_role key
-- (que ignora RLS). O navegador usa o Supabase apenas pra login. Então as
-- políticas públicas abaixo não serviam a ninguém — só permitiam que qualquer
-- pessoa, com a chave pública que vai no HTML, lesse os tokens do Mercado Pago
-- em restaurants (C1) e que um dono ativasse um destaque pago sem pagar (C2).

drop policy if exists "Restaurantes são visíveis publicamente" on public.restaurants;
drop policy if exists "Itens do cardápio são visíveis publicamente" on public.menu_items;

drop policy if exists "Leitura: destaques ativos no período ou do próprio dono" on public.restaurant_promotions;
drop policy if exists "Criação: só o dono do restaurante" on public.restaurant_promotions;
drop policy if exists "Atualização: só o dono do restaurante" on public.restaurant_promotions;
drop policy if exists "Exclusão: só o dono do restaurante" on public.restaurant_promotions;

-- Segunda tranca: mesmo que alguém crie uma política permissiva por engano no
-- futuro, os papéis do navegador continuam sem permissão nas tabelas.
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
