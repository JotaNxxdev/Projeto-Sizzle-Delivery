-- Avisos de status no WhatsApp também pra pedido feito pelo site.
-- Aditivo: valores padrão mantêm tudo como está pros pedidos existentes.

-- O cliente marcou "Receber avisos no WhatsApp" no checkout. Sem isso o bot
-- nunca chama ninguém que pediu pelo site.
alter table orders add column if not exists whatsapp_opt_in boolean not null default false;

-- Último sinal de vida do bot com o WhatsApp dessa loja conectado.
-- whatsapp_bot_enabled só diz que a loja já foi pareada um dia; é por esta
-- coluna que o checkout sabe se pode prometer o aviso agora.
alter table restaurants add column if not exists whatsapp_bot_seen_at timestamptz;

NOTIFY pgrst, 'reload schema';
