# Publicação gratuita: Pages, Render e Neon

O frontend Angular fica no Cloudflare Pages. A API ASP.NET Core roda como Web Service Docker no plano Free do Render. O banco PostgreSQL usa o projeto Neon dedicado `cronicas-production` em São Paulo. O navegador chama `/api/*` na origem de Pages; a Pages Function encaminha para a URL HTTPS fixa do Render definida por `API_ORIGIN`, inclusive os cookies de sessão. Credenciais ficam apenas no Render.

Instância atual: [Crônicas](https://cronicas-bsy.pages.dev/) e [saúde da API](https://cronicas-api-r4nx.onrender.com/health). A origem Pages precisa constar em `ALLOWED_ORIGINS` no Render. O proxy usa `API_ORIGIN` como secret de produção do Pages.

Para redes que encerram a conexão TLS com `*.pages.dev`, existe o endereço alternativo [Crônicas no Workers](https://cronicas-fallback.guilhermextra118.workers.dev/). `web/fallback-worker.mjs` serve o mesmo build Angular e encaminha `/api/*` à API Render na mesma origem do navegador. Os cookies são separados por domínio: o usuário precisa entrar novamente ao trocar de endereço, mas os dados permanecem na mesma API e no mesmo banco. O host alternativo não é indexado. Após cada atualização do frontend, publique também esse host com `npm run deploy:fallback` em `web`.

Cloudflare Containers exigem Workers Paid e não são usados neste projeto. O Render Free hiberna após 15 minutos sem tráfego; a primeira requisição pode demorar cerca de um minuto. O disco local do serviço é efêmero. Essa configuração serve a um grupo pequeno que aceite partidas ocasionais com início lento, sem garantia de disponibilidade contínua.

## Antes de publicar

1. Instale dependências e valide o frontend: `npm ci` na raiz; `npm ci && npm run build` em `web`.
2. Crie uma conta Render gratuita e conecte o repositório Git. O arquivo `render.yaml` define apenas um Web Service gratuito, sem PostgreSQL temporário do Render e com deploy automático desligado.
3. No Blueprint do Render, informe `ConnectionStrings__Default` com a conexão TLS do Neon em formato Npgsql e `ALLOWED_ORIGINS` com a origem HTTPS exata do Pages, por exemplo `https://cronicas.pages.dev`. A inicialização em produção exige o schema atualizado. Aplique o [SQL revisado](architecture/releases/README.md) em staging e depois no banco autorizado. Use `/health/live` para observar o processo e `/health/ready` para verificar a conexão com o banco.
4. Configure `API_ORIGIN` nas variáveis de produção do projeto Pages com a origem HTTPS do serviço Render, por exemplo `https://cronicas-api.onrender.com`. Não inclua barra final nem caminho.
5. Autentique o Wrangler (`npx wrangler login`) e publique o frontend com `npm run deploy:pages` somente depois da API responder em `/health`.
6. Verifique cadastro, sessão, campanha e permissões pela URL publicada. `/api/auth/me` sem sessão deve responder 401.

O deploy do Pages deve incluir a pasta `functions`; enviar somente os assets não publica o encaminhamento `/api/*`.

## Indexação

Apenas `/` é uma página pública indexável. `web/src/index.html` contém título, descrição, URL canônica, Open Graph, JSON-LD e conteúdo inicial legível sem JavaScript. `web/public/robots.txt` aponta para `sitemap.xml`, que contém somente a página inicial. A Function `web/functions/_middleware.ts` entrega o HTML da SPA em links diretos e marca rotas de conta, campanhas, convites, OBS e domínios de prévia com `X-Robots-Tag: noindex, nofollow, noarchive`. A API é excluída do rastreamento por `robots.txt`; autorização real permanece no backend.

Ao adotar domínio próprio, atualize juntos a URL canônica, as tags sociais, o JSON-LD, o sitemap, o domínio de produção na Function e `ALLOWED_ORIGINS`. Para acompanhar a descoberta da página, verifique a propriedade no Google Search Console e envie `https://cronicas-bsy.pages.dev/sitemap.xml`; o sitemap facilita a descoberta, mas não garante inclusão nos resultados.

## Serviços opcionais

- Transmissão. `WEBRTC_STUN_URLS` aceita uma lista de servidores separada por vírgulas. Para habilitar relay, informe também `WEBRTC_TURN_URLS` (por exemplo `turn:relay.example.org:3478?transport=udp,turns:relay.example.org:5349?transport=tcp`) e `WEBRTC_TURN_SECRET`. Use um segredo de pelo menos 32 bytes igual ao `static-auth-secret` do coturn com `use-auth-secret`. Configure o certificado para `turns:`, o mapeamento de IP público em caso de NAT e as portas de relay do coturn no firewall. A API emite credenciais temporárias a membros da sala. Teste UDP e TCP/TLS entre redes distintas, troca de dispositivos, compartilhamentos simultâneos e encerramento. No OBS, abra uma Browser Source e verifique atualização de retrato e recursos e a resposta após revogar a URL.
- Recuperação de senha. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_TLS`, `SMTP_FROM`, `SMTP_USERNAME` e `SMTP_PASSWORD` no Render. O Render Free bloqueia saída nas portas 25, 465 e 587. O provedor SMTP precisa oferecer uma porta permitida e compatível com STARTTLS. Teste entrega e consumo do link com uma conta descartável.
- Moderação comunitária. `COMMUNITY_MODERATORS` contém os UUIDs das contas autorizadas, separados por vírgulas. Os moderadores podem decidir denúncias e retirar versões do catálogo. Mantenha o acesso restrito às contas designadas.
- Encerramento de conta. Configure `PRIVACY_POLICY_VERSION`, `PRIVACY_CONTROLLER_NAME`, `PRIVACY_CONTACT` e `PRIVACY_RETENTION_DESCRIPTION` com os valores aprovados. Defina `ACCOUNT_CLOSURE_CAMPAIGNS=archive|block` e `ACCOUNT_CLOSURE_COMMUNITY=withdraw|keep`. Habilite `ACCOUNT_CLOSURE_ENABLED=true` após aprovação da política e validação com contas descartáveis. A descrição de retenção é exibida ao usuário. O agendamento e a expiração dos backups devem seguir a política aprovada pela operação.

## Backup e restauração

Use uma conexão PostgreSQL direta, com TLS, em uma máquina autorizada e com armazenamento persistente. Execute `pg_dump --format=custom --no-owner --no-acl --file=cronicas.dump` com o destino configurado pelas variáveis `PG*`. Armazene o arquivo cifrado fora do Render, com acesso restrito e rotação conforme a política aprovada. Registre o horário e o identificador da última migration. Restaure primeiro numa branch Neon descartável ou em PostgreSQL local com `pg_restore --exit-on-error --no-owner --no-privileges --dbname=cronicas_restore cronicas.dump`. Confira migrations, contagens e leitura de fichas antigas, arquivos e permissões com a API apontada para essa base. Ensaie o retorno antes de publicar.

## Limites e observação

- [Render Free](https://render.com/docs/free). O processo pode levar cerca de um minuto para acordar após 15 minutos sem tráfego HTTP ou WebSocket. O disco é efêmero. Use as verificações de disponibilidade e examine os logs estruturados de startup, readiness e erros das requisições.
- [Neon Free](https://neon.com/docs/introduction/plans). O plano publica 100 CU-horas e 1 GB por projeto, suspensão por inatividade e janela de restauração de seis horas. Acompanhe os limites no painel e retenha backups separados.
- [Cloudflare Workers Free](https://developers.cloudflare.com/workers/platform/limits/). Considere 100 mil requisições diárias por conta e 10 ms de CPU por requisição para o proxy. Confirme o upgrade WebSocket e a reconexão SignalR no endereço publicado.
- Use uma instância da API para a entrega de eventos SignalR. Os registros da outbox são duráveis, mas as assinaturas de conexão e salas ficam no processo. O cliente recupera o estado ao reconectar.
- Em ambiente local, execute `node scripts/local-load.mjs` contra a API com uma base descartável. O script limita o volume e recusa origens externas.

Nenhuma credencial de Neon ou Cloudflare pertence ao frontend, ao Blueprint ou ao repositório.
