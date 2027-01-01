# Prontidão para produção

**A implementação integral dos quatro materiais está pendente.** A matriz indica quais regras já são executáveis e onde ainda há lacunas.

A ficha de sessão e o registro das origens usam o esquema atual de persistência. O catálogo distingue as 61 origens de Estudos por identificador e preserva as concessões anteriores de Estivador. A [matriz de origens](docs/ESTUDOS_ORIGINS.md) discrimina o suporte a cada habilidade. Amalgamado tem um segundo perfil no mesmo registro. Antes de uma atualização, confira a preservação dos campos internos de consciência e toxicologia nos clientes que editam JSON. Os usos equivalentes das duas consciências e os modificadores externos sobre os máximos ainda requerem conferência da mesa.

A entrega atual abrange rolagens independentes de Ordem, ajustes manuais, nível e NEX por campanha, aprendizado de rituais, catálogo de armas, consultas ao Guia de VD 0–1000, instâncias independentes de ameaça, hordas, fases, adaptações e relógios narrativos. Os comandos de validação para PostgreSQL descartável e Chromium estão em [Testes](docs/TESTING.md).

Ainda faltam as fórmulas e os efeitos particulares da maioria dos rituais, a curadoria dos demais catálogos, as escolhas e progressões completas de personagem, a integração de regras opcionais e as demais adaptações e estágios de campanha de Estudos. Os materiais de referência ficam em arquivos locais.

Consulte [migrações](docs/DATA_MIGRATION.md), [validação](docs/TESTING.md) e [rastreabilidade](docs/RULES_TRACEABILITY.md).

## Catálogo central e terceira auditoria

* Revisar e aplicar o SQL idempotente de SharedSystemCatalog e CommunitySystemCatalog depois de NarrativeCollaboration. As orientações de inventário, retorno e preservação estão em [DATA_MIGRATION](docs/DATA_MIGRATION.md). Nenhuma campanha deve ser redirecionada pelo deploy.
* Publicar a API do commit validado em main no serviço Render existente. Conferir o SHA ativo e GET /health/ready. Publicar no Worker cronicas-fallback somente depois de confirmar a API. Conferir HTTP do dashboard, assets e a resposta de autenticação do catálogo sem credenciais. O Worker antigo deve continuar disponível para retorno de frontend. Conservar as duas migrations aditivas ao retornar os binários.
* Acompanhar a [matriz da auditoria](docs/UX_WORKSPACE.md) e os [ensaios](docs/TESTING.md). Permanecem abertos entre outros a seleção de múltiplas fichas para migração, o versionamento separado de todos os suplementos, a autorização por destinatário e a validação de acessibilidade com leitor de tela.
