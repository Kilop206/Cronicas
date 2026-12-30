# Crônicas

A [ficha de Ordem](docs/CHARACTER_CREATION.md) mantém recursos, defesas e rolagens ao alcance durante a sessão. Use **Geral** para fixar ataques, rituais, habilidades e valores da ficha. **Progressão** inclui as [61 origens de Estudos do Outro Lado](docs/ESTUDOS_ORIGINS.md) quando o mestre permite o material e ativa as origens do suplemento. A mesa confirma os usos e ajusta os recursos separadamente das rolagens.

Abra **Compêndio da ficha** para pesquisar equipamentos, rituais ou origens de treinamento. O botão de subtração das barras de PV, PE e SAN desconta primeiro os pontos temporários registrados. Em **Duas consciências**, o mestre pode vincular o segundo perfil de Amalgamado. Veja as [regras cobertas](docs/RULES_TRACEABILITY.md) e a [situação de cada ritual](docs/RITUAL_TRACEABILITY.md).

Ordem Paranormal 1.3 tem regras por campanha, catálogo e aprendizado de rituais, rolagens independentes e instâncias de ameaça com estado próprio. O mestre pode configurar hordas, consultar o Guia de VD 0 a 1000 e gerenciar relógios narrativos. A cobertura e as lacunas estão na [matriz](docs/RULES_TRACEABILITY.md), no [motor de regras](docs/RULES_ENGINE.md) e na [validação](docs/TESTING.md).

A ficha concentra inventário, catálogo de armas e rolagens. O escudo do mestre acompanha fases, adaptações e histórico de encontros. A organização desses fluxos usa como referência funcional a documentação do [C.R.I.S. self-host](https://github.com/SuppaHackaD/cris-selfhost#o-que-funciona).

Consulte a [revisão técnica do produto](docs/revisao-do-produto.md) para os fluxos de fichas pessoais, registros de campanha, escudo do mestre e instruções da migration `PersonalWorkspace`.

Feiticeiros & Maldições 2.5.2 agora tem um modelo, ficha e motor próprios. Consulte [a cobertura e as pendências](docs/feiticeiros-maldicoes.md): criação guiada, testes, recursos, combate, alma, rituais, domínios e algumas aptidões possuem ações automáticas; o catálogo completo de efeitos individuais e o executor do Grimório ainda não estão concluídos.

O módulo de fichas agora usa definições versionadas por sistema, renderizadores especializados e um editor universal de layouts. Consulte [a arquitetura de fichas](docs/sheets.md) para adicionar sistemas, templates, regras e componentes.

Workspace de campanhas de RPG de mesa com contas e controle de sessões, convites, fichas, NPCs, sistemas editáveis, universos, wiki, documentos, sessões, dados, chat e encontros. A sala usa WebRTC direto entre navegadores para câmeras e múltiplas telas; portraits e recursos têm fontes para OBS.

Campanhas novas começam sem sistema pronto. O proprietário pode criar uma ficha livre, cujos campos cada jogador preenche, ou um sistema estruturado. Neste último, o editor permite montar até oito páginas com blocos de identidade, retrato, recursos, campos tipados, texto, inventário, habilidades e histórico. Cada página pode usar grade de 12 colunas ou posicionamento livre em porcentagens, com imagem de fundo HTTPS e proporção própria. A ficha pode usar visual de investigação, fantasia ou arquivo clássico, com cor de destaque configurável. Cada bloco possui estilo e dimensões. Recursos podem usar os valores básicos ou campos numéricos definidos pelo sistema. Também é possível editar as definições de campos e do layout em JSON, validadas pelo servidor sem execução de código. Sistemas antigos com apenas campos continuam legíveis e podem receber um layout ao serem editados. A composição é autoral e não incorpora regras ou artes do [C.R.I.S.](https://crisordemparanormal.com/) ou do [Fichas de Nimb](https://fichasdenimb.com.br/FichasdeNimb).

O produto não inclui tabletop/VTT. O [site publicado](https://cronicas-fallback.guilhermextra118.workers.dev) usa o Worker Cloudflare existente, API .NET no Render Free e PostgreSQL no Neon. O projeto Pages anterior estava indisponível na conferência de 23/11/2026; consulte o [registro da publicação](docs/architecture/releases/2026-11-23-invitation-management.md). A transmissão ainda precisa de validação com navegadores e OBS reais.

## Desenvolvimento local

Requer Docker. Para executar API e frontend fora dos contêineres, instale .NET SDK 10 e Node compatível com Angular 21.

1. Copie `.env.example` para `.env` e altere `POSTGRES_PASSWORD`.
2. Execute `docker compose up --build`.
3. Acesse `http://localhost:8081`. O Mailpit fica em `http://127.0.0.1:8025`.

O PostgreSQL usa o volume `postgres_data`; a API aplica migrações ao iniciar. `/health` verifica o banco. Para executar sem os contêineres de API/frontend, inicie `docker compose up -d db mailpit`, configure `ConnectionStrings__Default` e `ALLOWED_ORIGINS=http://127.0.0.1:4200`, execute `dotnet run --urls http://127.0.0.1:5099` em `api/Chronicles.Api` e `npm ci && npm start` em `web`.

## Transmissão e OBS

Entre na sala da campanha para ligar câmera, microfone ou compartilhar a tela. A API autoriza o participante e encaminha a sinalização SignalR; o áudio e vídeo trafegam diretamente entre navegadores usando STUN público. Várias pessoas podem compartilhar telas simultaneamente. Espectadores e fontes OBS não publicam mídia pela interface.

Escolha a qualidade da câmera na sala (360p, 480p ou 720p). A tela compartilhada usa até 15 quadros por segundo. Cada fonte OBS se conecta apenas ao dono do personagem selecionado e recebe somente a câmera, poupando conexões e o envio de áudio e tela para cada Browser Source.

O proprietário gera links da campanha, válidos por sete dias e compartilháveis com vários participantes do papel escolhido. A lista de convites ativos permite desativar cada link, mantendo quem já participa. Na ficha, edite portrait, fundo e recursos. Gere uma URL de portrait para **Browser Source** no OBS Studio (sugestão: 980 × 360); gerar outra revoga a anterior. Trate a URL como segredo de leitura visual.

A ficha também oferece uma URL de câmera + portrait para Browser Source de 1920 × 1080. Faça login na fonte pelo botão **Interagir**. Ela entra na sala sem publicar mídia e seleciona a câmera do dono da ficha. Cada fonte OBS conta como conexão WebRTC adicional. Redes que bloqueiam conexão direta podem exigir TURN, que não está configurado nesta versão gratuita. A reconexão e a apresentação em OBS ainda precisam de teste com mídia real.

## Cloudflare Pages

O Angular é publicado em **Cloudflare Pages**. Uma Pages Function encaminha `/api/*` para a API .NET em um Web Service gratuito do Render; PostgreSQL fica no projeto Neon dedicado. O navegador usa a origem de Pages, inclusive para os cookies de sessão. O serviço gratuito pode hibernar e exige uma rotina de backup externa antes de armazenar campanhas reais. Consulte [o guia de implantação](docs/cloudflare-pages.md).

## Verificação

- `dotnet build api/Chronicles.Api/Chronicles.Api.csproj`
- `npm run lint`, `npx tsc --noEmit -p tsconfig.app.json` e `npm run build` em `web`
- `node scripts/smoke.mjs` com o stack em execução (`SMOKE_BASE_URL` define a origem). O smoke cobre contas, campanhas, convites, permissões, fichas e versões, sistemas, universos, relações, pesquisa, narrativa, dados, chat, encontros e OBS. `SMOKE_MAILPIT_URL` ativa a verificação de recuperação de senha.
- `node scripts/room-smoke.mjs` testa entrada, sinalização, espectador e revogação da sala SignalR com o stack em execução.
- `docker run --rm -v "${PWD}:/workspace" -w /workspace cronicas-api-build sh -c 'dotnet restore tests/Chronicles.Rules.Tests/Chronicles.Rules.Tests.csproj --ignore-failed-sources && dotnet run --project tests/Chronicles.Rules.Tests/Chronicles.Rules.Tests.csproj --no-restore'` executa os testes determinísticos do parser de dados após criar a imagem com `docker build --target build -t cronicas-api-build ./api/Chronicles.Api`.

## Arquitetura modular e extensões

A refatoração incremental mantém a stack e as fichas especializadas. Consulte [arquitetura implementada](docs/architecture/TARGET_ARCHITECTURE.md), [fronteiras e pendências](docs/architecture/MODULE_BOUNDARIES.md), [plano de migração](docs/architecture/MIGRATION_PLAN.md) e [guia de plugins](docs/plugins/RPG_SYSTEM_GUIDE.md). Há [instruções locais](docs/development/LOCAL_SETUP.md), [testes e evidências](docs/development/TESTING.md) e [capturas reais](docs/visual-validation/architecture/README.md).

O novo release exige revisar/aplicar a migration aditiva de outbox antes de iniciar a API em produção. Startup de produção não altera o banco automaticamente. O SQL está em `docs/architecture/releases/`.

## Estrutura

- `api/Chronicles.Api`: composition root e adaptadores HTTP/SignalR em `Features/`.
- `api/Chronicles.Api/modules`: Domain, Application e Infrastructure; EF/migrations ficam na infraestrutura.
- `web`: Angular e design system.
- `render.yaml`: configuração da API no Render Free; `web/wrangler.jsonc` e `web/functions`: Pages e encaminhamento da API.
- `docs/architecture/`: diagnóstico, arquitetura resultante, fronteiras, dados, eventos, segurança, decisões e roadmap.

Não inclua `.env` ou credenciais no repositório. Consulte `docs/architecture.md` para limites atuais e próximos passos.

## Qualidade, privacidade e acabamento

Consulte a [auditoria de qualidade](docs/quality-audit.md) para mudanças, comandos executados e pendências priorizadas, e as [capturas da validação](docs/visual-validation/quality/README.md). A interface oferece `/privacy`, `/terms` e `/cookies` sem login. Os textos descrevem o código atual e indicam informações do controlador/contato, retenção e condições jurídicas ainda pendentes; precisam de validação antes da abertura pública. Existe exportação/correção de perfil e encerramento de sessões; exclusão automática de conta ainda não foi implementada.

Somente a home é indexável no host principal. Metadados/títulos por rota e 404/500 HTTP são servidos pelas Functions/Worker; os documentos legais em validação, previews e áreas privadas permanecem noindex. Fontes OBS não recebem rodapé ou avisos gerais sobrepostos. Não há rastreadores integrados, banner de consentimento nem PWA. Google Fonts e imagens HTTPS externas continuam fazendo requisições ao respectivo provedor, como informado na política.

Verificações adicionais:

- `npm run test:quality` após `npm --prefix web run build` valida o HTML real do build, políticas de indexação, headers, ícones e helpers.
- `npm run preview:quality` serve esse build em `http://127.0.0.1:8082`, com a API local em 5099; configure `ALLOWED_ORIGINS` para a origem do preview. O helper é local, encaminha REST e não é um servidor de produção/WebSocket.
- `npm --prefix web run test:quality:browser` executa os fluxos do Chrome contra esse ambiente. Use apenas banco local descartável: o script cria contas e campanhas de teste. O Chrome e as dependências Playwright existentes precisam estar instalados.
- `node web/generate-brand-icons.mjs` regenera PNG/ICO a partir do SVG existente usando Chrome/Playwright.

A CSP permite os recursos necessários à interface e à mídia, sem scripts inline/eval. O build mantém CSS minificado e desativa `inlineCritical` para não depender de handlers inline. Ao alterar fontes, origens, mídia ou a otimização do Angular, repetir o teste de navegador e conferir violações da CSP. Antes de publicar, validar backups/restauração, SMTP/DNS, privacidade e configuração dos hosts conforme o relatório; esta auditoria não realizou deploy.
