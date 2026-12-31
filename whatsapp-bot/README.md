# Bot de WhatsApp — Sizzle Delivery

Bot que permite o cliente **fazer pedido** e **receber status** direto pelo WhatsApp
(inclusive de pedido feito no site, se o cliente marcar a opção no checkout),
usando a biblioteca não-oficial [Baileys](https://github.com/WhiskeySockets/Baileys)
(conexão via QR Code, igual o WhatsApp Web).

**Isso é um serviço separado do site.** A Vercel (onde o site roda) não mantém
processos ligados o tempo todo — por isso o bot precisa rodar num VPS, 24 horas,
com PM2 ou similar. Ele nunca é implantado junto com o site.

O bot **não calcula preço nem grava pedido direto no banco**: tudo passa pelas
rotas do site (`/api/orders/preview` e `/api/orders`), autenticado por um token
interno. O servidor do site é a única fonte de verdade sobre preço, cardápio,
cupom e regras do restaurante — o bot só conversa e repassa.

## Só avisos (padrão) ou também pedidos

Por padrão o robô **só manda avisos de status**; ele ignora quem escreve
pro número. Com `WHATSAPP_AUTO_REPLY_ENABLED=true`, responde com o link do site, no
máximo uma vez por dia (nunca ligue isso num número pessoal). Pra aceitar pedido pela conversa, use `WHATSAPP_ORDERS_ENABLED=true`
no `.env` — só então o `WHATSAPP_BOT_API_TOKEN` é obrigatório.

## Arquitetura (resumo)

```
whatsapp-bot/
├── src/
│   ├── messaging/        → adapter.ts (interface) + baileys-adapter.ts (implementação)
│   ├── conversation/      → flow.ts (máquina de estados PURA, sem rede/banco) + testes
│   ├── catalog.ts         → lê cardápio do Supabase (só pra EXIBIR, nunca pra calcular preço)
│   ├── order-client.ts    → chama /api/orders/preview e /api/orders no site
│   ├── sessions.ts        → carrinho/etapa da conversa, pausa de atendente, rate limit
│   ├── dedupe.ts          → idempotência por message id (evita responder 2x)
│   ├── status-watcher.ts  → avisa o cliente quando o status do pedido muda
│   ├── engine.ts          → liga tudo isso numa mensagem só
│   └── index.ts           → sobe 1 sessão do WhatsApp por restaurante habilitado
├── scripts/
│   ├── connect.ts          → pareia o WhatsApp de um restaurante (mostra o QR Code)
│   └── unpause.ts          → CLI de emergência pra reativar o bot pra um número
└── sessions/<restaurantId>/  → credenciais do WhatsApp de cada restaurante (NUNCA comitar)
```

Trocar o Baileys por uma API oficial (Twilio, Meta Cloud API) no futuro = escrever
um novo arquivo em `src/messaging/` implementando a mesma interface `MessagingAdapter`.
Nada em `conversation/`, `order-client.ts`, `sessions.ts` etc. precisa mudar.

## Pré-requisitos no site (Sizzle)

Antes de rodar o bot, confirme que:

1. A migration `supabase/migrations/014_whatsapp_bot.sql` e a `018_whatsapp_status_updates.sql`
   já foram rodadas no Supabase.
2. A variável de ambiente `WHATSAPP_BOT_API_TOKEN` está configurada na Vercel do
   site com um valor longo e aleatório — **o mesmo valor** vai no `.env` do bot.
3. Cada restaurante que vai usar o bot tem uma **chave Pix manual** cadastrada
   em "Minha loja" no painel do dono (campo "Chave Pix (usada no pedido por
   WhatsApp)") — é o que aparece pro cliente quando ele escolhe pagar por Pix.

## Variáveis de ambiente

Copie `.env.example` pra `.env` e preencha (veja os comentários no arquivo):

| Variável | O que é |
|---|---|
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Mesmo projeto Supabase do site |
| `SIZZLE_API_BASE_URL` | URL do site em produção (ex.: `https://seu-dominio.vercel.app`) |
| `WHATSAPP_BOT_API_TOKEN` | Igual à variável de mesmo nome na Vercel |
| `WHATSAPP_ORDERS_ENABLED` | `true` liga o pedido pela conversa (padrão `false`, só avisos) |
| `WHATSAPP_AUTO_REPLY_ENABLED` | `true` responde a quem escrever com o link do site (padrão `false`) |
| `SESSION_EXPIRY_MINUTES` | Depois de quanto tempo sem mensagem a conversa reseta (padrão 30) |
| `RATE_LIMIT_MAX_MESSAGES` / `RATE_LIMIT_WINDOW_SECONDS` | Limite de mensagens por cliente, pra evitar spam |
| `PAUSE_AUTO_EXPIRE_HOURS` | Depois de quanto tempo uma pausa de "atendente" esquecida expira sozinha |
| `PAIRING_SERVER_PORT` | Porta do servidor de pareamento usado pela tela "Configurar WhatsApp" do painel (padrão `3344`) — ver "Expondo o servidor de pareamento" |

**Nunca** commite o `.env` nem coloque essas variáveis em código do site — o
`WHATSAPP_BOT_API_TOKEN` em especial dá permissão de criar pedido em nome de
qualquer cliente; trate como senha.

## Rodando localmente (para testar)

```bash
npm install
cp .env.example .env   # e preencha
npm test                # roda os testes de conversation/flow.ts
```

## Conectando o WhatsApp de um restaurante (QR Code)

Cada restaurante usa **um número de WhatsApp próprio** (de preferência um chip
separado, nunca o WhatsApp pessoal de alguém — a biblioteca é não-oficial e o
número conectado corre risco de ser suspenso pelo WhatsApp).

### Opção 1 — pelo painel do dono (recomendado)

Com o processo principal (`npm start` / PM2) rodando e o servidor de
pareamento acessível pelo site (ver "Expondo o servidor de pareamento"
abaixo), o próprio dono do restaurante faz tudo sem acesso ao VPS:

1. No site, **Painel do Restaurante → WhatsApp → Configurar WhatsApp**.
2. Clica em "Gerar QR Code" e escaneia com **WhatsApp → Configurações →
   Dispositivos conectados → Conectar um dispositivo**, no celular do número
   que vai atender.
3. A tela atualiza sozinha e mostra "WhatsApp conectado" assim que a conexão
   abre — o bot já habilita `whatsapp_bot_enabled` e começa a atender esse
   número automaticamente, sem precisar de nenhum passo manual no banco.

### Opção 2 — direto no terminal do VPS (sem precisar expor nada pra internet)

1. Pegue o `id` do restaurante (no painel do dono, ou direto no Supabase, tabela `restaurants`).
2. Rode:
   ```bash
   npm run connect -- <restaurantId>
   ```
3. Um QR Code aparece no terminal. Escaneie do mesmo jeito da opção 1.
4. Depois de conectar, o script ativa a loja e encerra sozinho. Da próxima vez que o
   processo principal (`npm start`) subir, esse restaurante já entra na lista e usa a sessão salva — **sem pedir QR Code de novo**.

Repita pra cada restaurante que for usar o bot.

## Expondo o servidor de pareamento (pra Opção 1 funcionar)

O processo principal já sobe, junto com as sessões do WhatsApp, um servidor
HTTP interno na porta `PAIRING_SERVER_PORT` (padrão `3344`) — é ele que o site
chama pra iniciar o pareamento e buscar o QR Code. Essa porta **não deve ser
exposta direto pra internet**: coloque um reverse proxy com HTTPS na frente
(nginx + certbot, Caddy, etc.) e aponte um subdomínio pra ela, por exemplo:

```nginx
server {
  server_name bot.seu-dominio.com;
  location / {
    proxy_pass http://127.0.0.1:3344;
  }
}
```

Depois, nas variáveis de ambiente do **site** (Vercel), configure
`WHATSAPP_BOT_URL=https://bot.seu-dominio.com` e `WHATSAPP_BOT_API_TOKEN` com
o **mesmo valor** usado no `.env` do bot. Sem essas duas variáveis no site, a
tela "Configurar WhatsApp" mostra um aviso e a Opção 2 continua funcionando
normalmente — o bot em si nunca depende desse servidor pra atender mensagem,
só pro pareamento inicial pelo painel.

## Rodando de graça num computador Windows

Serve pra começar sem pagar servidor: o robô funciona enquanto o computador
estiver ligado, com internet e sem suspender.

1. Instale o [Node.js LTS](https://nodejs.org).
2. Abra `iniciar-robo.bat`. Na primeira vez ele cria e abre o `.env`: preencha e salve.
3. Abra `conectar-whatsapp.bat`, cole o id da loja e escaneie o QR Code.
4. Abra `iniciar-robo.bat` de novo e deixe a janela aberta.

Se o computador ficar desligado, os avisos das últimas 48h saem quando ele
voltar. O checkout só oferece o aviso se o robô deu sinal nos últimos 5 minutos.

## Subindo no VPS com PM2

```bash
npm install
npm install -g pm2      # se ainda não tiver
pm2 start npm --name sizzle-whatsapp-bot -- start
pm2 save
pm2 startup             # pra sobreviver a reinício do servidor
```

Pra ver os logs: `pm2 logs sizzle-whatsapp-bot`.
Pra reiniciar depois de uma atualização de código: `git pull && npm install && pm2 restart sizzle-whatsapp-bot`.

## Protegendo e fazendo backup da pasta `sessions/`

A pasta `sessions/<restaurantId>/` guarda as **credenciais de login** do
WhatsApp daquele número — equivalente a estar logado no WhatsApp Web
permanentemente. Quem tiver acesso a esses arquivos consegue ler e mandar
mensagem como aquele número.

- **Permissões no VPS**: deixe a pasta legível só pelo usuário que roda o bot:
  ```bash
  chmod 700 sessions
  chmod -R 600 sessions/*/*
  ```
- **Nunca** coloque `sessions/` num repositório git público (o `.gitignore`
  deste projeto já exclui o conteúdo dela por padrão — só o diretório vazio
  fica versionado).
- **Backup**: faça backup regular da pasta inteira (ex.: `tar` + envio pra um
  storage privado), do mesmo jeito que você faria backup de qualquer segredo
  de produção. Restaurar o backup num VPS novo recoloca a sessão sem precisar
  escanear o QR Code de novo.
- **Se a pasta for perdida** (disco corrompido, VPS recriado sem backup
  etc.): não tem recuperação — é necessário rodar `npm run connect --
  <restaurantId>` de novo pra cada restaurante afetado e escanear o QR Code
  outra vez. Nenhum pedido ou dado do site é perdido nesse caso (o bot não
  guarda nada além da sessão do WhatsApp em si); só a conexão com aquele
  número precisa ser refeita.

## Pausa de atendimento ("falar com atendente")

Quando o cliente digita *atendente*, o bot para de responder aquele número
(fica marcado em `whatsapp_customer_sessions.paused_for_agent`). Pra voltar a
responder:

1. **Normal**: o dono acessa **Painel do Restaurante → WhatsApp** no site e
   clica em "Reativar bot pra esse número", depois de já ter resolvido por
   fora (ligando, respondendo pelo WhatsApp normal da loja, etc.).
2. **Emergência / sem acesso ao painel**: rode no bot:
   ```bash
   npm run unpause -- <restaurantId> <telefone-sem-ddi>
   ```
3. **Rede de segurança**: se ninguém reativar, a pausa expira sozinha depois
   de `PAUSE_AUTO_EXPIRE_HOURS` (padrão 4h) e o bot volta a responder.

## Testes

```bash
npm test
```

Cobre o fluxo completo do pedido (do "1 - Fazer pedido" até a confirmação),
voltar ao menu (`0`/`menu`), cancelar (`cancelar`), pausa de atendente e
entradas inválidas em cada etapa (`src/conversation/flow.test.ts`). A máquina
de estados (`flow.ts`) é testada isoladamente, sem WhatsApp nem banco de
dados de verdade — por isso os testes rodam instantâneos e sem configurar nada.
