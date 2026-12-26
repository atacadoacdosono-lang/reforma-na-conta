# Reforma na Conta (protótipo)

Simulador grátis de CBS e IBS e gerador do PDF da NFS-e, usando o código aberto da Receita Federal (licença MIT).
"Reforma na Conta" é nome provisório.

## O que tem aqui
- Raiz: o site para a Vercel (pasta de saída: public).
  - public/ : página (index.html, app.js, style.css), privacidade (rascunho, tem campos para preencher), créditos com a licença MIT, tabelas (data/) e o gerador de PDF em WASM (danfse/).
  - api/calcular.js : recebe a simulação e chama a calculadora na VPS (variáveis CALC_API_URL e CALC_API_TOKEN).
  - api/lead.js : recebe o contato. Destino: Supabase (SUPABASE_URL e SUPABASE_SERVICE_KEY, tabela "leads") ou um webhook (LEAD_WEBHOOK_URL).
  - dev-server.js : para testar no computador.
- vps/ : serviço systemd, Caddyfile e o prompt para o Claude Code da VPS instalar a calculadora.
- ferramentas/ : script que gera as tabelas a partir do banco da calculadora e o teste automático no navegador.

## Testado em 25/12/2026
Busca de produto e serviço, tratamentos com redução, cálculo 2026/2027/2033 na API real da Receita (versão 1.7.3, banco V0074),
formulário de contato, impressão do relatório e PDF da NFS-e gerado no navegador.

## Ainda não feito
- Publicar na Vercel e instalar na VPS.
- Escolher onde ficam os contatos (Supabase, planilha ou webhook).
- Envio do relatório por e-mail (hoje o relatório é baixado em PDF pela impressão do navegador).
- Calculadora do Simples: precisa das alíquotas efetivas da empresa (vêm do DAS), por isso ficou para a versão paga.

## Publicar na Vercel
1. Na Vercel: Add New > Project > importe este repositório. Framework: Other. Não precisa de comando de build.
2. Em Settings > Environment Variables, crie CALC_API_URL (endereço da calculadora na VPS, terminando em /api) e CALC_API_TOKEN (o mesmo token do Caddy/Traefik).
3. Para guardar os contatos (projeto Supabase "reforma-na-conta", tabela "leads", criado em 26/12/2026): SUPABASE_URL = https://obwmxxjwfmhxmkitstxe.supabase.co e SUPABASE_SERVICE_KEY = a chave secreta (service_role ou secret) em Supabase > Project Settings > API Keys. Essa chave nunca vai no código nem no chat.
