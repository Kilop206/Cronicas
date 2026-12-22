# Gestão de fichas e controles

A lista de personagens permite buscar nomes ignorando acentos e ordenar por nome ou atualização. A busca não altera dados. Criar um personagem abre sua ficha; falhas de carregamento têm uma ação de tentar novamente.

O botão **Excluir ficha** aparece para o proprietário e mestres autorizados da campanha. A confirmação pede o nome exato, preserva a versão revisada e aceita cancelamento/Escape com retorno do foco ao botão. A operação fica indisponível enquanto há alterações locais pendentes, salvamento, ação de regras, anotações secretas não salvas, migração ou conflito remoto.

`DELETE /api/characters/{id}?version=N` exige sessão e versão positiva. A aplicação verifica permissões/versão; o adaptador repete as verificações dentro da transação e bloqueia a linha da ficha. Uma revisão desatualizada retorna 409. Um vínculo com encontro também retorna 409, mantendo a ficha e o encontro: o participante precisa ser removido pelo fluxo de encontros antes da exclusão.

A exclusão é permanente. As relações já existentes removem histórico, inventário, habilidades, favoritos e notas privadas, e a URL de OBS perde o acesso. A transação publica `CharacterDeleted` pelo outbox existente. Não há migration SQL nova nem exclusão de dados pessoais de produção durante os testes.

Os grupos de ações receberam espaçamento; os controles principais usam alvos de pelo menos 44 px em telas pequenas/dispositivos de toque. Exportar/importar, recuperação de erros, ações da ficha e a confirmação de exclusão foram incluídos nessa revisão. A impressão oculta controles de gestão.

Validação: `CharacterDeletionTests` verifica a política da aplicação. `CharacterDeletionPersistenceTests` força conflitos de serialização encapsulados pelo provedor, confere rollback, cascatas e evento único, preservando erros desconhecidos. `scripts/character-lifecycle-smoke.mjs` verifica o contrato HTTP/PostgreSQL, versões, vínculos com encontros, exclusões concorrentes e indisponibilidade das relações/OBS após a exclusão. `web/character-management-browser.mjs` usa fixtures isoladas para busca/ordenação, criação, confirmação, cancelamento/Escape/foco, conflito de versão, retorno ao elenco, leitura e tamanho/espaçamento dos botões no celular. As fixtures não comprovam persistência no banco.

A publicação e os resultados estão no [registro de 15/11/2026](architecture/releases/2026-11-15-barriers-character-management.md).

## Fichas pessoais

- Em **Acesso e arquivamento**, a pessoa proprietária pode convidar uma conta para leitura ou edição e revogar esse acesso. O servidor verifica a permissão individual em cada recurso. O acesso de edição permite trabalhar na ficha. Histórico, anotações pessoais, fontes OBS e gestão de acesso ficam com a pessoa proprietária.
- A publicação usa uma descrição redigida para a página pública. O link exibe nome, imagens enviadas, retrato configurado, recursos e essa descrição. Arquivar retira a página pública do ar. Desarquivar recupera a visibilidade configurada.
- Para transferir, informe o email do destinatário. Ele aceita em **Minhas fichas**, digitando o nome da ficha. Para associar a uma campanha compatível, a pessoa proprietária seleciona uma campanha da qual participa e confirma o nome. Essas operações encerram os acessos individuais e revogam a URL de retrato OBS. As anotações pessoais anteriores ficam no JSON de exportação da conta.
- **Imagens da ficha** recebe retrato e token. O navegador converte JPEG, WebP ou PNG em PNG antes do envio. A API verifica dimensões e codificação e remove metadados. A exportação da conta inclui o conteúdo dessas imagens em Base64.
- **Imprimir / salvar PDF** usa o diálogo de impressão do navegador. O histórico mantém revisões dos dados da ficha, com restauração mediante conferência da versão atual.
