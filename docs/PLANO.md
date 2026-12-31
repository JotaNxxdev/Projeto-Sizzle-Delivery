# Plano do Sizzle

**Meta:** um restaurante de verdade trabalhar uma semana no Sizzle sem precisar de nós.

**Regras**
1. Uma etapa por vez. A próxima só começa com a atual no ar e testada.
2. Ideia nova vai para a Etapa 5, a menos que seja um erro grave.
3. Cada etapa termina com um roteiro curto de teste.

## Etapa 1: fechar o que está aberto
- [x] Corrigir os achados do relatório de segurança
- [ ] Trocar o acesso ao Mercado Pago que ficou exposto
- [ ] Ativar a assinatura do webhook do Mercado Pago
- [ ] Ligar a proteção contra senha vazada no Supabase
- [ ] Trocar a chave secreta do Google e confirmar que o app está publicado
- [ ] Colocar cada conta no papel certo
- [ ] Testar um pedido do começo ao fim com os quatro tipos de conta

## Etapa 2: nenhum pedido ou dinheiro se perde
- [ ] Pagar depois um Pix que ficou pendente
- [ ] Devolver o dinheiro ao recusar ou cancelar um pedido pago
- [ ] Renovar sozinho o acesso ao Mercado Pago, antes de vencer
- [ ] Deixar claro ao restaurante quando o Pix ainda não foi pago
- [ ] Tela de erro amigável e aviso para nós quando algo falhar

## Etapa 3: pronto para a primeira loja
- [ ] Política de privacidade, termos de uso e exclusão de conta
- [ ] E-mail de confirmação confiável
- [ ] Contato que funcione na página para restaurantes
- [ ] Liberar, prorrogar ou bloquear uma loja pelo painel do admin
- [ ] Teste vencido bloqueia também as ações, não só a tela
- [ ] Limpar lojas e pedidos de teste

## Etapa 4: uma loja real, por 1 a 2 semanas
- [ ] Confirmar custos fixos (hospedagem para uso comercial, backup do banco)
- [ ] Acompanhar o uso e corrigir só o que aparecer
- [ ] Cobrar por Pix, manualmente

## Etapa 5: cobrar e crescer
- [ ] Assinatura na página para restaurantes e diferença entre os planos
- [ ] Robô de WhatsApp ligado 24 horas, com número próprio
- [ ] Domínio próprio e nome "Sizzle" na tela de login do Google
- [ ] Ideias: aceitar pedidos automaticamente, taxa por bairro, API oficial da Meta
