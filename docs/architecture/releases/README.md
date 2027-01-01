# Release da refatoração arquitetural

As duas migrations abaixo foram aplicadas ao banco de produção em 11/11/2026, com autorização explícita, snapshot e ensaio em branch isolada. Consulte o [registro de execução](2026-11-11-production-migrations.md). A aplicação da branch `refactor/modular-rpg-architecture` permanece separada de main; essa execução não publicou novos binários nem frontend.

## SQL em ordem

1. `integration-outbox-up.sql`: da migration `20261104120000_NpcThreatSheets` até `20261104172257_IntegrationOutbox`.
2. `character-system-versions-up.sql`: até `20261109121911_CharacterSystemVersions`, adicionando tabela, coluna nullable, FKs/índices e trigger de imutabilidade.

Ambos são idempotentes, gerados pelo EF e executados duas vezes na suíte PostgreSQL em banco temporário. Nenhum deles atribui versões a personagens ou altera valores existentes. Conferir migrations realmente aplicadas antes de decidir quais scripts são necessários; não assumir o estado de produção pelo estado local.

## Publicação

Revisar SQL, backup restaurável, configuração e janela de mudança. Validar a sequência e o comportamento de startup em staging. Aplicar somente com autorização para o banco de destino; produção não executa migrations automaticamente. Publicar API, verificar `/health/ready`, leitura/escrita, autorizações e rotas v1. Depois publicar frontend: ele usa `/api/characters/{id}/system` e precisa da API correspondente. Conferir refresh de SPA e assets.

Antes de habilitar o uso da fixação em produção, conservar um binário compatível para retorno. A ação é opt-in por mestre; não executar chamadas em massa para preencher fichas existentes. Verificar uma ficha legada, uma fixada, cópia, OBS e edição do template sem alterar a ficha fixada.

## Retorno

Antes de qualquer captura, o Down de versões pode ser validado contra tabela vazia. Após haver capturas, ele aborta deliberadamente e não deve ser contornado. Rollback de aplicação precisa continuar reconhecendo os vínculos; um binário anterior a esse recurso pode ignorá-los e migrar campos de fichas fixadas. Não usar esse binário para edição após fixações.

Outbox também deve ser mantida ao voltar um binário; não executar seu Down com eventos pendentes. Os arquivos Down são referências técnicas para cenários vazios controlados, não comandos de limpeza de produção. Não apagar capturas, remover triggers ou desfixar dados para facilitar um deploy.

## Migração assistida de fichas

A ADR 0005 usa o schema de versões já listado acima, sem outro SQL. Publicar a API com as três rotas `system-migrations` antes do frontend que as consome. Em staging, fixar uma ficha descartável, alterar seu modelo, revisar/aplicar a migração, confirmar o histórico e retornar por outra prévia. Não executar migrações de personagens em massa como parte do deploy. O backend mantém estado, captura, recibo e outbox na mesma transação; a autorização de publicação não substitui a revisão por ficha.

## Fichas, comunidade e privacidade

Confira a última entrada em `__EFMigrationsHistory` e execute somente os arquivos seguintes necessários, em ordem. Prepare e restaure um backup de teste antes de aplicar ao destino autorizado.

1. [`personal-workspace-up.sql`](personal-workspace-up.sql) até `20261221192227_PersonalWorkspace`.
2. [`character-sharing-up.sql`](character-sharing-up.sql) até `20261221201405_CharacterSharing`.
3. [`community-and-privacy-up.sql`](community-and-privacy-up.sql) até `20261221203348_CommunityAndPrivacy`.

Publique uma API compatível com as permissões e as contas encerradas antes do frontend. As duas últimas migrations adicionam colunas e tabelas. As fichas existentes começam privadas e ativas. As versões publicadas guardam a definição utilizada na publicação. Os Downs abortam se o novo schema já contiver dados que seriam descartados. Para rollback após uso, mantenha o schema e use um binário que respeite as novas autorizações. Se for necessário voltar a um binário anterior às permissões, interrompa as escritas e restaure um backup verificado com a perda pós-backup aprovada pela operação.

## Grupos, registros e colaboração

Após IndividualHomebrew, aplique na ordem indicada e valide a cadeia primeiro em um banco descartável.

1. [CampaignWorkspace](campaign-workspace-up.sql) acrescenta capas, grupos de participantes, público de grupo e versões de registros narrativos.
2. [NarrativeCollaboration](narrative-collaboration-up.sql) acrescenta a associação entre grupos e personagens, comentários e arquivos.

Ambos os scripts são idempotentes. Eles não reescrevem o conteúdo das fichas. Os métodos Down recusam a remoção de dados novos em uso. Antes de reverter, faça uma cópia verificada e planeje a preservação do conteúdo. A reversão do aplicativo antigo, por si só, não oferece suporte ao público de grupo.
