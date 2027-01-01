# Arquitetura e entregas

> Registro histórico de funcionalidades. Para a refatoração de 04–05/11/2026, consulte [arquitetura implementada](architecture/TARGET_ARCHITECTURE.md), [situação da migração](architecture/MIGRATION_PLAN.md) e [testes](development/TESTING.md). A existência deste registro não significa que todos os contextos legados já foram isolados.

## Núcleo atual

- Angular standalone, TypeScript estrito e SCSS com tokens. O frontend chama `/api` na mesma origem da aplicação.
- ASP.NET Core 10 Minimal API, EF Core e PostgreSQL. Cloudflare Pages serve os assets Angular. A Pages Function encaminha `/api/*` por HTTPS à API .NET no Render Free. O banco Neon é independente do serviço web e precisa de backup externo. O disco do Render é efêmero; nenhum dado durável fica nele.
- Cookies HttpOnly, Secure em produção e SameSite Lax guardam sessões aleatórias. O banco armazena somente o hash da chave. A conta lista sessões ativas e permite encerrar acessos antigos; logout, revogação e troca de senha retiram suas conexões da sala. Senhas usam `PasswordHasher<T>` e recuperação por código de uso único.
- Campanhas exigem associação no servidor. O proprietário pode gerar links da campanha reutilizáveis por vários participantes, válidos por sete dias, para mestre, co-mestre, jogador ou espectador. A API guarda apenas o hash do token e aceita o link em transação, com uma participação/evento por conta mesmo sob concorrência. Quem já participa abre a campanha sem alterar o papel atual. Convites legados já consumidos permanecem inválidos. Proprietários podem alterar papéis e remover participantes; a API revoga o participante de mídia associado.
- Personagens pertencem a uma campanha e a um usuário. O proprietário da ficha ou um mestre autorizado pode editar e duplicar; qualquer membro pode consultar os campos públicos. Campanhas novas não recebem sistema padrão. Sem sistema, ou com sistema de ficha livre, os campos manuais são validados por tipo primitivo, tamanho e chave. Sistemas estruturados definem campos tipados e um layout versionado no JSON existente: até oito páginas, blocos em grade de 12 colunas ou posicionamento livre percentual, imagem HTTPS, proporção, estilos e cor. O servidor limita posições aos limites da página e URLs de fundo a HTTPS. Os blocos de recurso podem apontar para campos numéricos do sistema. O editor visual e o JSON manual são validados no servidor sem executar código do usuário. Esquemas antigos armazenados como array de campos continuam legíveis. A ficha tem controle de versão, histórico e restauração. Inventário e habilidades são persistidos com versões e permissões da ficha; a duplicação copia ambos. Expressões de habilidades passam pelo parser seguro de dados e rolam no histórico da campanha. A impressão do navegador permite salvar PDF. Anotações secretas ficam em tabela e endpoints exclusivos para mestres; campos secretos dinâmicos definidos pelo sistema ainda não existem.
- NPCs têm fichas simplificadas com aparência, personalidade, motivação, relações, localização, vida e estado narrativo. Somente mestres criam e editam; jogadores recebem apenas NPCs publicados e nunca o campo de segredos. A lista é paginada, busca por nome e controla versões nas edições. NPCs podem participar de encontros; quando o encontro é ativado, a iniciativa revela nome e recursos aos jogadores, inclusive de NPCs privados, sem revelar os segredos da ficha. Alterações de vida no encontro atualizam o NPC.
- A URL de OBS contém uma chave aleatória de 256 bits; seu hash é persistido. Ela revela somente nome, portrait, fundo e recursos, pode ser revogada e não dá acesso à campanha.
- Universos podem ser associados a várias campanhas. Artigos possuem visibilidade de campanha, privada ou de mestre; relações persistidas oferecem backlinks e respeitam a visibilidade de ambas as pontas. Documentos, sessões e wiki da campanha possuem edição autorizada e revelação de pistas. Dados são analisados por parser restrito, rolados com geração criptográfica e guardados com idempotência; chat e encontros também são persistidos.
- A pesquisa global consulta campanhas, personagens, NPCs, universos, artigos e registros narrativos com filtros de autorização aplicados na consulta ao banco.
- A sala usa SignalR para presença e sinalização WebRTC, com associação à campanha verificada no servidor. Cada navegador estabelece conexões diretas por participante usando STUN público. Câmeras oferecem perfis de 360p a 720p; telas usam 15 quadros por segundo. Cada fonte OBS indica um personagem, e o servidor só autoriza sinalização com o dono dele. Essas conexões negociam apenas recepção da câmera, evitando enviar áudio e tela a fontes que não usam essas faixas. O registro de presença em memória atende à instância única do Render Free; revogação de associação ou papel remove as conexões do grupo. OBS entra como conexão somente de leitura e compõe câmera, portrait e recursos. Não há tabletop, VTT, mapas táticos ou tokens de tabuleiro.
- Migrações aplicam o esquema no início da API; `/health` verifica PostgreSQL. Antes de ampliar o número de instâncias, migrar em etapa controlada.

## Publicação

`web/wrangler.jsonc` configura Pages. `API_ORIGIN` aponta a Pages Function para uma origem HTTPS fixa do Render. `render.yaml` configura um Web Service Docker Free com deploy automático desligado; a conexão com Neon e a origem permitida são preenchidas como secrets no Render. O Render Free hiberna após inatividade, de modo que a primeira requisição pode demorar. A autorização permanece na API. Cloudflare Containers foram removidos do caminho ativo para evitar Workers Paid.

O armazenamento de imagens ainda aceita URLs HTTPS externas. O próximo passo é armazenamento configurável de arquivos, com upload autenticado, validação de formato e tamanho, ownership e URLs de leitura controladas. A configuração local continua em Docker Compose para desenvolvimento.

## Fases seguintes

| Fase | Entrega verificável |
| --- | --- |
| 2 | Campos secretos dinâmicos, modelos de ficha e permissões mais granulares. |
| 3 | Links internos no texto com autocompletar, anexos e mídia de documentos, pistas associadas a sessões. |
| 4 | Validar mídia com participantes reais, reconexão, múltiplos compartilhamentos e cenas individuais para OBS; sincronização de eventos da campanha. |
| 5 | Fórmulas tipadas e progressão para sistemas, imagens e tipografia configuráveis por ficha, upload autenticado. Não há módulo de tabletop. |
| 6 | Testes de integração e E2E completos, acessibilidade, auditoria, observabilidade e publicação. |

## Limites atuais

A mídia WebRTC ainda precisa de teste real com dois navegadores, reconexão e OBS Browser Source. Sem TURN, algumas redes e firewalls impedem conexão direta. Cada participante envia um fluxo para cada outro, então o uso de CPU e banda cresce com o tamanho do grupo. O hub mantém presença em memória e exige uma única instância; escalar requer registro compartilhado. A fonte pública de portrait consulta recursos a cada três segundos. Mapas táticos e tabletop estão fora do escopo.

## Espaço pessoal e campanhas

O [guia do espaço de trabalho](UX_WORKSPACE.md) descreve as projeções autenticadas, as regras de visibilidade de registros, os anexos, as preferências do navegador e as migrações aditivas.

## Edições compartilhadas de sistemas

Antes desta revisão, EfParanormalEditionStore materializava Ordem por proprietário e a criação Angular salvava outros modelos como projetos privados. Agora SystemCatalog declara as cinco edições permitidas e a migration SharedSystemCatalog publica registros sem proprietário. O identificador de família vem de TemplateId. O UUID permanente da edição permite usar as FKs existentes. Uma versão arquivada por definição e hash continua necessária para fixação, histórico e compatibilidade das fichas pessoais. O índice único por sistema e hash e o bloqueio da origem durante a primeira fixação evitam duplicação concorrente.

```mermaid
erDiagram
    Familia ||--|{ RpgSystem : publica
    Usuario o|--o{ RpgSystem : possui_projeto_privado
    RpgSystem ||--o{ RpgSystemVersion : congela
    Projeto ||--o{ HomebrewRelease : publica
    HomebrewRelease o|--o| RpgSystem : referencia_comunitaria
    RpgSystem o|--o{ Campanha : edicao
    Campanha o|--o{ Personagem : inclui
    RpgSystemVersion o|--o{ Personagem : fixa
    Campanha ||--o{ NPC : organiza
    Personagem ||--o{ Revisao : registra
```

Familia é uma identidade lógica do catálogo. O perfil de Ordem permanece em ParanormalRulesJson com revisão por campanha. O renderizador consulta a edição efetiva do personagem. Uma ficha sem versão fixada em campanha segue a origem da campanha. O fluxo livre sem sistema continua válido.

* O seletor usa GET /api/systems/catalog com projeção dos metadados necessários. GET /api/systems permanece a biblioteca pessoal. O alias POST /api/systems/ordem/base faz apenas leitura.
* Uma edição central exige UUID presente na relação publicada e proprietário nulo. A busca, a criação e o vínculo usam essa barreira. Projetos privados continuam exigindo propriedade para uso independente e edição. Participar de uma campanha autoriza somente as leituras previstas em seu contexto. Não há concessão geral a registros órfãos.
* A criação da campanha valida a referência na mesma transação da inclusão do proprietário. Projetos e variantes independentes continuam explícitos. Nenhuma ação de favorito altera o banco de sistemas.
* As definições embarcadas são carregadas uma vez por processo. Não há cache compartilhado de fichas, permissões, perfis ou dados de campanha. Publicar outra edição requer outro recurso imutável, outro UUID e outra migration revisada. Não alterar ReleaseOne ou os arquivos publicados. A administração é feita pelo processo de release.
* Próximos passos incluem centralizar a política de uso em todos os adaptadores, separar metadados de publicação e licenciamento, preparar o ciclo de recomendação entre edições, fixar extensões individuais sem cópia e auditar composição por fonte.

### Acesso, versões e revogação

SystemAccess.Usable delimita novas fichas, busca, migração e leitura direta. O catálogo projeta metadados com a mesma visão available_system_releases. EfRpgSystemCampaignAccess e EfCharacterWriteStore mantêm bloqueio compartilhado da publicação durante a validação do vínculo. O autor mantém o rascunho particular. Publicar outra versão gera outro identificador de edição vinculado ao mesmo projeto. A edição antiga não é reescrita. O ID da versão de origem de variantes criadas pelo catálogo ou pela cópia de publicação fica em ForkedFrom. Um projeto publicado não pode ser excluído pela API de sistemas.

Favoritos do catálogo são chaves locais por conta e família. A aplicação não seleciona automaticamente versões comunitárias. As cinco edições centrais são estáveis e cada família gerenciada tem uma edição publicada neste release. Acionar a criação não grava uma definição. Extensões e opções de Ordem continuam no perfil revisado da campanha ou na ficha pessoal. Dependências externas não são habilitadas implicitamente. Ver DATA_MIGRATION para critérios de elegibilidade, inventário e limites.

### Compêndio por edição

GET /api/compendium aceita systemId. O parâmetro ausente mantém Ordem 1.3. A consulta de Ordem utiliza os catálogos mecânicos da aplicação. Para as outras edições centrais, Compendium.ForEdition lê os recursos fixos e expõe as seções, intervalos, opções, colunas, fórmulas e ocupações disponíveis. Definições da comunidade e privadas passam por SystemAccess.Usable em cada consulta. A resposta tem páginas de 24 registros. Favoritos de outras edições usam chaves com o UUID da edição. O navegador envia apenas as chaves da seleção. O catálogo de referência não concede aquisições. A ficha mantém suas próprias verificações. A cobertura mecânica das demais famílias permanece parcial.
