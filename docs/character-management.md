# Gestão de fichas e controles

A lista de personagens permite buscar nomes ignorando acentos e ordenar por nome ou atualização. A busca não altera dados. Criar um personagem abre sua ficha; falhas de carregamento têm uma ação de tentar novamente.

O botão **Excluir ficha** aparece para o proprietário e mestres autorizados da campanha. A confirmação pede o nome exato, preserva a versão revisada e aceita cancelamento/Escape com retorno do foco ao botão. A operação fica indisponível enquanto há alterações locais pendentes, salvamento, ação de regras, anotações secretas não salvas, migração ou conflito remoto.

`DELETE /api/characters/{id}?version=N` exige sessão e versão positiva. A aplicação verifica permissões/versão; o adaptador repete as verificações dentro da transação e bloqueia a linha da ficha. Uma revisão desatualizada retorna 409. Um vínculo com encontro também retorna 409, mantendo a ficha e o encontro: o participante precisa ser removido pelo fluxo de encontros antes da exclusão.

A exclusão é permanente. As relações já existentes removem histórico, inventário, habilidades, favoritos e notas privadas, e a URL de OBS perde o acesso. A transação publica `CharacterDeleted` pelo outbox existente. Não há migration SQL nova nem exclusão de dados pessoais de produção durante os testes.

Os grupos de ações receberam espaçamento; os controles principais usam alvos de pelo menos 44 px em telas pequenas/dispositivos de toque. Exportar/importar, recuperação de erros, ações da ficha e a confirmação de exclusão foram incluídos nessa revisão. A impressão oculta controles de gestão.

Validação: `CharacterDeletionTests` verifica a política da aplicação. `CharacterDeletionPersistenceTests` força conflitos de serialização encapsulados pelo provedor, confere rollback, cascatas e evento único, preservando erros desconhecidos. `scripts/character-lifecycle-smoke.mjs` verifica o contrato HTTP/PostgreSQL, versões, vínculos com encontros, exclusões concorrentes e indisponibilidade das relações/OBS após a exclusão. `web/character-management-browser.mjs` usa fixtures isoladas para busca/ordenação, criação, confirmação, cancelamento/Escape/foco, conflito de versão, retorno ao elenco, leitura e tamanho/espaçamento dos botões no celular. As fixtures não comprovam persistência no banco.

A publicação e os resultados estão no [registro de 15/11/2026](architecture/releases/2026-11-15-barriers-character-management.md).

## Exclusão de campanha

O proprietário encontra **Excluir campanha** nas configurações. A confirmação exige o nome exato e a revisão que está na tela. A exclusão remove os registros da campanha, como convites, encontros e NPCs. Os personagens voltam para **Minhas fichas** dos seus proprietários, com seu sistema, inventário e histórico. As notas reservadas aos mestres da campanha são excluídas junto com ela.

## Atualizações de sistema

Salvar ou restaurar uma revisão do sistema recalcula as fichas pessoais e as fichas das campanhas que usam esse sistema. Um vínculo direto preserva o sistema de origem se a campanha trocar de sistema e acompanha as revisões da origem. O histórico mantém as capturas anteriores das fichas vinculadas. Renomear um campo no editor move seu valor para a nova chave. Remover um campo mantém seu valor no histórico e nos dados preservados da ficha. Se os valores existentes forem incompatíveis com o novo esquema ou com a edição, o servidor rejeita a atualização inteira.

Em **NPCs e ameaças**, o seletor **Modelo do sistema** vincula o NPC ao modelo escolhido. Atualizações de modelo alcançam os campos que ainda acompanham seus valores padrão, com preservação de personalizações, segredos, visibilidade e recursos em uso. Instâncias de ameaças já criadas em encontros mantêm o próprio estado e a própria ficha. Apagar um modelo desfaz os vínculos com ele e preserva as fichas dos NPCs afetados.

NPCs anteriores a essa funcionalidade podem ser vinculados pelo mesmo seletor na edição. Aplicar a migração acrescenta os campos de vínculo sem deduzir a origem de fichas anteriores. [Migração dos vínculos de NPC](architecture/releases/npc-system-template-links-up.sql)

## Visibilidade e compartilhamento

A pessoa proprietária escolhe a visibilidade em **Acesso e arquivamento**.

- **Privada** é o padrão para fichas pessoais. Uma ficha pessoal também pode ter acesso individual de leitura ou edição concedido pelo proprietário. Uma ficha privada vinculada à campanha só fica visível para quem é dono dela e ainda integra a campanha. Ela sai das listas compartilhadas, dos encontros e da busca de outros participantes.
- **Apenas para a campanha** é o padrão das fichas vinculadas. Integrantes da campanha podem consultar a ficha segundo suas funções. Vincular uma ficha pessoal a uma campanha ativa essa visibilidade e encerra compartilhamentos individuais e links anteriores.
- **Pública** disponibiliza uma página de leitura por link, inclusive para visitantes sem conta. A página exibe nome, imagens, recursos e a descrição pública. Campos personalizados e campos internos da ficha ficam sujeitos às permissões da aplicação. Restringir a visibilidade ou arquivar a ficha encerra o acesso público.

Tornar uma ficha de campanha privada oculta suas participações e rolagens identificadas de outros integrantes. Os registros são preservados. Quando o proprietário volta a compartilhar a ficha, as participações voltam a aparecer nos encontros correspondentes.

O endpoint de gestão valida a revisão da ficha ao salvar. A migração preserva fichas pessoais publicadas, fichas pessoais privadas e fichas que já eram acessíveis à campanha. O SQL idempotente é aplicado antes de iniciar uma versão nova da API. [Migração de privacidade de fichas](architecture/releases/character-sheet-privacy-up.sql)

## Fichas pessoais

- Em **Acesso e arquivamento**, a pessoa proprietária pode convidar uma conta para leitura ou edição e revogar esse acesso. O servidor verifica a permissão individual em cada recurso. O acesso de edição permite trabalhar na ficha. Histórico, anotações pessoais, fontes OBS e gestão de acesso ficam com a pessoa proprietária.
- Para transferir, informe o email do destinatário. Ele aceita em **Minhas fichas**, digitando o nome da ficha. Para associar a uma campanha compatível, a pessoa proprietária seleciona uma campanha da qual participa e confirma o nome. Essas operações encerram os acessos individuais e revogam a URL de retrato OBS. As anotações pessoais anteriores ficam no JSON de exportação da conta.
- **Imagens da ficha** recebe retrato e token. O navegador converte JPEG, WebP ou PNG em PNG antes do envio. A API verifica dimensões e codificação e remove metadados. A exportação da conta inclui o conteúdo dessas imagens em Base64.
- **Imprimir / salvar PDF** usa o diálogo de impressão do navegador. O histórico mantém revisões dos dados da ficha, com restauração mediante conferência da versão atual.
