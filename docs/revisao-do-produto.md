# Revisão técnica do Crônicas

## Diagnóstico

| Área | Estado encontrado e decisão |
| --- | --- |
| Arquitetura | Angular e API .NET em monólito modular. O domínio e a aplicação têm contratos estáveis para fichas, sistemas e campanhas. Os adaptadores mais antigos ainda consultam EF diretamente. A revisão reaproveitou as fronteiras existentes. |
| Persistência | PostgreSQL, EF Core, versões de fichas, revisões e outbox transacional. `CampaignId` obrigatório acoplava fichas e rolagens às campanhas. Registros narrativos tinham contador de revisão sem checagem no `UPDATE` do banco. |
| Identidade e acesso | Cookies de sessão, revogação, recuperação por email, limitação de requisições, autorização por campanha e projeção restrita de OBS. Registros rotulados como privados podiam ser lidos por mestres. O comportamento foi corrigido na API, na pesquisa e na agenda. |
| Fichas e regras | Fichas livres e especializadas, autosave, duplicação, inventário, habilidades, favoritos, restauração, PDF pelo navegador e intercâmbio JSON já estavam implementados. O registro de plugins contém Ordem Paranormal, D&D, Tormenta20, Call of Cthulhu e Feiticeiros & Maldições. As regras específicas continuam nos módulos de cada edição. |
| Conteúdo | Sistemas próprios já têm campos, fórmulas declarativas, layouts, definições de NPCs, revisões e importação/exportação. A busca anterior cobria campanhas, personagens, NPCs, universos e registros. Faltavam tipos narrativos de uso recorrente e referências entre registros. |
| Sessões | Encontros já oferecem iniciativa, rodadas e condições. Dados, fichas e documentos estavam em páginas diferentes. O escudo combina esses fluxos sobre as mesmas APIs. |
| Interface | A apresentação pública e formulários de acesso usavam slogans, números decorativos e ilustração abstrata em CSS. A revisão priorizou o nome de cada fluxo, os registros que o usuário pode abrir e as ações disponíveis. |
| Qualidade e dependências | Há suites de regras, arquitetura, persistência em PostgreSQL e navegadores, além de verificação dos dois proxies. O build inicial carregava páginas de sessão e pesquisa que o visitante não utiliza. As páginas passaram a carregar por rota. |

## Contratos e decisões

- Uma ficha pessoal tem `campaignId: null`. A lista `GET /api/characters` retorna fichas próprias e fichas com acesso individual concedido. A criação usa `POST /api/characters` com `{ "character": { … }, "systemId": null }`. Um `systemId` pertencente ao usuário fixa a definição vigente e permite o editor especializado. As rotas antigas de campanha mantêm o formato de entrada.
- A ficha pessoal usa as mesmas revisões, validações, inventário e favoritos. As anotações privadas são acessíveis apenas pelo proprietário e fazem parte da exportação de dados da sua conta. A criação de fontes de retrato para OBS continua sendo uma ação explícita. O link de câmera depende de uma sala de campanha.
- O intercâmbio de ficha usa `format: "cronicas-character"` e `formatVersion: 1`. A importação lê até 256 KB e aplica nome, imagens, recursos e campos à ficha editada, cuja definição de sistema precisa ser compatível. O intercâmbio de modelos usa `format: "cronicas.sheet-template"` e `formatVersion: 1`, com limite de 2 MB. O sistema importado passa pelas validações da API ao salvar.
- Em registros de campanha, `private` significa apenas o autor, `gm` significa mestres e `campaign` significa participantes da campanha. Diário, linha do tempo e missões se somam a sessões, documentos e enciclopédia. Missões aceitam `main` e `side`. O contador de revisão protege as mudanças simultâneas no PostgreSQL. Revelação e exclusão feitas pela interface enviam a revisão apresentada ao usuário.
- Referências entre registros são bidirecionais, limitadas a 100 por registro e podem ser vistas por quem tem acesso às duas pontas. A relação exige dois registros da mesma campanha. Candidatos são filtrados no servidor por campanha, visibilidade e título.
- `/campaigns/:id/screen` reúne o controlador de encontros, fichas, dados, registro no diário e revelação de documentos. Notificações SignalR invalidam o elenco e o encontro, com recuperação de estado na reconexão e consulta de contingência durante a desconexão. O avanço envia rodada e turno esperados. A ativação de encontros serializa a decisão por campanha.
- `/api/rolls` guarda rolagens pessoais. Rolagens de campanhas continuam na coleção da campanha. A expressão aceita até 80 caracteres, 12 termos e 40 dados de 2 a 100 faces. `4d6kh3+d4-1` mantém três dados do primeiro grupo, soma `d4` e subtrai 1. `kl` mantém os menores. O parser usado pelas regras de edição mantém seu formato anterior.
- A pesquisa segmenta os resultados por tipo e inclui sistemas próprios, inventário e habilidades das fichas acessíveis. O atalho Ctrl+K ou Cmd+K leva à pesquisa. Os modelos de ficha podem ser exportados a partir da definição visual ou do JSON atual do editor.

## Implantação

Aplique [o SQL idempotente da migração](architecture/releases/personal-workspace-up.sql) após `20261109121911_CharacterSystemVersions` e antes de subir a API em produção. A migração permite fichas e rolagens sem campanha, amplia a coluna da expressão de dados, cria índices para consultas pessoais e adiciona as referências narrativas. As fichas de campanha existentes preservam vínculo e conteúdo. O downgrade recusa dados que o esquema anterior não consegue representar. A atualização usa a configuração de PostgreSQL existente.

## Cobertura e limites

- Validações locais executadas com .NET 10, PostgreSQL 17 e Chromium. As suítes de regras, arquitetura e persistência passaram. A migração foi aplicada em banco descartável, com verificação do snapshot, reexecução do SQL, rollback técnico sem dados incompatíveis e reaplicação. Os smokes HTTP e SignalR verificaram revisão fixa, exportação de anotações próprias, busca, separação entre contas, referências invisíveis aos jogadores, conflitos simultâneos e invalidação de fichas pessoais e de campanha. O teste com navegador verificou cadastro, autosave após recarregar, intercâmbio JSON, escudo do mestre e diário em telas de 390 e 1440 pixels.
- ESLint, TypeScript, 28 verificações Node, cinco modelos de RPG, publicação Release da API e build Angular passaram. O bundle inicial do frontend ficou em 558,22 kB brutos, com transferência estimada de 136,36 kB. Páginas de pesquisa, encontros e registros ficam em bundles carregados sob demanda. A recuperação por email foi testada na persistência local. SMTP e mídia em condições reais exigem validação operacional.
- O lockfile atualiza `ws` de 7.5.13 para 7.5.16. A auditoria npm das dependências de produção retornou zero avisos após o ajuste. [Registro do aviso](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)
- As regras de Ordem Paranormal automatizadas continuam ligadas à edição 1.3 e à cobertura registrada na auditoria de regras. Esta revisão verificou regressões do motor e manteve o alcance das regras publicadas no projeto. [Auditoria de regras](rules-audit.md)
- A gestão de fichas oferece publicação opcional, leitura ou edição por conta, arquivamento, transferência aceita pelo destinatário e associação a campanha. A visualização anônima usa um contrato próprio com nome, recursos, imagens enviadas e descrição pública. Retratos e tokens são normalizados e persistidos. O PDF usa o diálogo de impressão do navegador. [Gestão de fichas](character-management.md)
- O catálogo comunitário guarda versões com changelog, visibilidade, autoria, denúncias e validação transitiva de referências. A adoção duplica a definição autorizada do próprio pacote. Dependências permanecem referenciadas por versão. Modelos aceitam efeitos declarativos sobre recursos, com condição opcional e acesso de mestre quando definido.
- Artigos de universo podem representar entidades sem campanha e agora possuem referências tipadas, backlinks e busca contextual. Campanhas podem indicar sua época no universo. A visibilidade permanece restrita a usuários com acesso às duas pontas. Os vínculos diretos com fichas e registros operacionais da campanha seguem separados dos artigos.
- O encerramento de conta exige configuração de política e confirmação por senha. A operação revoga acesso, remove fichas pessoais e imagens e aplica o tratamento configurado de campanhas e publicações. O registro de encerramento fica disponível para auditoria. Agendamento de retenção operacional e validação de restauração do ambiente publicado dependem da configuração do operador. [Implantação](cloudflare-pages.md)

## Dependências humanas

- Disponibilizar fontes e comprovar licença para conteúdo oficial adicional de Ordem Paranormal e suplementos, inclusive qualquer futura edição incompatível.
- Definir controlador, canal de privacidade, prazo de retenção e tratamento de campanhas compartilhadas quando uma conta for excluída. Validar os textos públicos com o responsável legal.
- Autorizar o release de produção e a execução da migração no banco hospedado. Validar backup, restauração, envio de email e transmissão em redes reais com as credenciais e dispositivos de operação.
