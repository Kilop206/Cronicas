# Migração de dados

## Compatibilidade da criação guiada de Ordem em 30/12/2026

Sem alteração do esquema SQL. Novas propriedades de campanha têm padrões compatíveis e o perfil de equipamento aceita a ausência de `curses` e `equipped`. A ficha usa os indicadores reservados `op_trilha_*`, `op_poder_*`, `op_pd_atual` e `op_eo_*` no estado já versionado. Não renomeie os identificadores publicados. Cada leitura de classe reconhece um nome básico antigo quando falta a chave mecânica. A gravação sincroniza as duas representações ao editar a classe. Nomes personalizados, divergências antigas sem edição da classe e máximos existentes ficam preservados.

O assistente não executa migração em massa. Para atualizar uma definição antiga, revise as diferenças pelo fluxo de migração assistida, confira os valores manuais e use o histórico antes de aceitar outro modelo.

## Ficha de sessão e origens de Estudos

O esquema relacional permanece inalterado. A distribuição guiada grava o código estável de origem em `op_origem_estudos` na tabela de estado da própria ficha. `op_origem_usada` registra a marcação manual de um uso limitado. A API protege os dois valores contra alterações diretas pelo salvamento da ficha. Códigos de origem publicados não devem ser renumerados.

Fichas anteriores com `op_estudos_estivador` continuam recebendo a projeção de Estivador quando a regra está habilitada. O nome digitado à mão não concede poderes automaticamente, pois há origens homônimas. Os favoritos pertencem ao navegador, separados por usuário e personagem, e ficam fora das exportações e do histórico compartilhado.

## Migrações anteriores

As migrações adicionam regras versionadas às campanhas, estado de instâncias de ameaça, identificação de origem no histórico de dados e relógios narrativos.

| Migração | Dado acrescentado | Comportamento de registros anteriores |
| --- | --- | --- |
| `20261227155500_ParanormalCampaignRules` | Configuração opcional em JSONB com revisão | Campanhas sem configuração gravada usam a progressão existente. |
| `20261227161000_EncounterThreatInstances` | JSONB e revisão por participante | Participantes antigos conservam o vínculo com a ficha de NPC. Novas instâncias são cópias independentes. |
| `20261227162000_DiceRollSubjects` | Identidade e origem opcionais de rolagem | Resultados e privacidade existentes permanecem no histórico. |
| `20261227163000_ParanormalClocks` | Relógios por campanha | Campanhas anteriores passam a ter uma lista inicialmente vazia. |
| `20261228120000_ParanormalInventoryProfiles` | Perfil opcional por item, com espaços, categoria, armazenamento e referência | Itens anteriores mantêm peso, quantidade, notas e revisão. Os espaços ficam pendentes até o usuário classificá-los. |

As revisões de NPC e os registros de manobras e presença anteriores são preservados. O novo fluxo deixa o histórico anterior disponível no contexto em que foi registrado.

O registro de treinamento e a escolha de Intelecto de Estudos usam o estado versionado já existente. Fichas antigas conservam bônus e perícias manuais. O registro guiado fica disponível após a distribuição de atributos e as escolhas necessárias. A atualização dispensa migração SQL.

O catálogo de rituais é entregue com a API. Registros de aprendizado usam o estado versionado e entradas escritas no campo livre de rituais continuam na ficha. Hordas novas acrescentam um perfil opcional ao JSON da instância. O perfil é gravado somente ao adicionar uma horda. Esses dois recursos dispensam alteração de esquema SQL.

Armas do catálogo gravam novas linhas na tabela de ataques existente. A capacidade adaptativa é opcional na ficha da criatura. Fase confirmada, nota e adaptações ativas são gravadas no JSON da instância do encontro. Instâncias anteriores passam a exibir a sugestão de fase quando a campanha usa o Guia. Esses campos usam o esquema SQL existente.

O [SQL idempotente de Ordem](architecture/releases/ordem-paranormal-up.sql) parte da migração `20261221203348_CommunityAndPrivacy`. A suíte de persistência gera e executa esse intervalo em PostgreSQL local. A inicialização em produção exige as migrações aplicadas antes de colocar a versão em serviço.

A migração de inventário parte de `20261227194500_NpcSystemTemplateLinks`. O PostgreSQL só permite reverter a coluna quando ela estiver vazia. [SQL idempotente de inventário](architecture/releases/paranormal-inventory-up.sql)

Em 29/12/2026, a publicação de `00a9e55` aplicou a migração de inventário no Neon de produção. A verificação confirmou a coluna JSONB opcional e a entrada correspondente no histórico de migrações. O deploy da API foi `dep-dcprc5dckfvc73cmb2p0`, e a versão do Worker foi `fa00c8ac-4916-41db-96ef-8b49d5739ef0`.

As modificações de equipamentos usam o perfil JSON de inventário. Uma edição de cliente antigo que omite a lista preserva as modificações registradas na mesma referência. A interface envia uma lista vazia ao remover a última modificação.

Valide as migrações em banco descartável e em uma cópia de homologação antes de aplicar a produção. A reversão de instâncias para o índice antigo exige que o encontro possa ser representado sem duplicatas. A reversão dos novos campos de rolagem exige que os resultados existentes caibam nos limites antigos de tamanho. O PostgreSQL rejeita a reversão se essas condições não forem satisfeitas.

## Estado adicional das fichas de Ordem

Os campos opcionais `__ordem_dupla_v1` e `__ordem_toxicologia_v1` são armazenados no JSON de campos já versionado. A criação do vínculo ou o registro de substâncias escreve o estado pelo motor de regras. Não há nova coluna, preenchimento retroativo nem conversão automática de fichas antigas. Clientes que reenviam a ficha devem preservar esses campos sem modificá-los. A validação rejeita alterações diretas, incluindo a remoção de um vínculo. Uma troca usa a versão esperada da mesma ficha e preserva o identificador usado no encontro e no inventário.

## Catálogo compartilhado de 01/01/2027

O inventário prévio no PostgreSQL descartável encontrou seis sistemas de Ordem em dois grupos de JSONB. Quatro linhas sem carimbo tinham quatro vínculos de campanha. Duas linhas carimbadas tinham duas versões arquivadas. A igualdade dentro desses grupos não comprova identidade com a edição publicada. Nenhum desses vínculos foi reescrito pela migration. Os resultados da base sintética não foram extrapolados para a produção.

1. Gerar o SQL em ambiente descartável conforme TESTING e revisar `shared-system-catalog-up.sql`. Fazer backup operacional e inventariar a base alvo em ambiente autorizado antes de liberar. A etapa de produção continua manual.
2. Aplicar a migration de dados `20270101140000_SharedSystemCatalog` após NarrativeCollaboration. São cinco inserções por UUID estável, sem novos campos. Uma colisão de conteúdo interrompe a transação. O downgrade conserva os registros e as versões referenciadas. A versão anterior da aplicação não oferece o catálogo.
3. Aplicar também a migration de publicações comunitárias descrita abaixo. Publicar a API antes do cliente. Confirmar que um usuário novo vê cinco edições e nenhum projeto pessoal. Criar uma ficha, conferir a versão fixada, criar outra campanha e conferir o vínculo. Para novas publicações, manter a edição anterior legível.
4. Em Sistemas, abrir **Revisar vínculos com o catálogo**. Selecionar um projeto pessoal. GET /api/systems/{id}/consolidation simula a operação. Nenhuma gravação é executada pela prévia. A confirmação POST exige o digest emitido ao titular.
5. A comparação inclui nome, descrição e a árvore JSON inteira. Ignora somente a marca de publicação. Campos desconhecidos, layout, histórico, fórmulas e ordem dos arrays são relevantes. Uma variante, dependências de NPC ou publicações e versões pessoais divergentes impedem a troca. O plano trata apenas campanhas próprias com papel de proprietário e fichas pessoais próprias. Outras referências ficam na origem.
6. A confirmação revalida o conjunto de IDs e revisões, transfere os vínculos elegíveis e registra revisão de ficha com a origem, o destino e o digest. A transação registra os eventos de campanha. Um plano obsoleto ou reaplicado responde 409. O sistema original continua acessível pelo identificador antigo. Não há exclusão, conversão de variantes em extensões ou restauração automática em lote.

### Checklist da refatoração de sistemas

| Itens | Cobertura e limites |
|---|---|
| 1–7, 12–14, 33, 36–37 | Núcleo compartilhado validado para cinco edições. Catálogo, criação pessoal e campanha com dez contas simultâneas. NPCs continuam ligados ao contexto de campanha. |
| 8–11, 19–26, 38 | Parcial. Edições fixas, variantes explícitas, favoritos locais, gestão por release e migração assistida prévia. Autoria, retirada de publicações e origem de novas variantes pelo catálogo disponíveis. Pendentes concessão individual, recomendação de versões comunitárias e migração multiversão em lote. |
| 15–18, 27, 39 | Parcial. Perfis separados no mesmo sistema. Pendentes publicação independente de suplementos, dependências e resolução explícita de conflitos por versão. |
| 28–32, 40 | Parcial. Prévia conservadora por projeto. Pendentes inventário operacional global, aliases para exportações, trilha de auditoria específica de campanha e recuperação em lote. |
| 34–35, 41–44 | Parcial. Projeção leve, controles de acesso, compêndio por edição e isolamento depois da retirada. Pendentes medições de carga, matriz completa de revogação e validação da implantação autorizada. |

## Intercâmbio narrativo v1

Em Documentos, mestres podem revisar até 500 registros e 2.000 pares. O formato é JSON UTF-8 ou ZIP contendo somente `manifest.json` na raiz, sem extração em disco. Limite de leitura de 896 KiB, com margem na exportação e na confirmação. A interface também converte CSV com cabeçalho `key,kind,title,category,body` e arquivos Markdown por destino escolhido.

```json
{
  "format": "cronicas.narrativa/1",
  "entries": [
    {"key":"farol","kind":"wiki","title":"Farol de pedra","category":"local","body":"Registro do local."},
    {"key":"carta","kind":"documents","title":"Carta","category":"pista","body":"Registro do texto."}
  ],
  "links": [{"from":"farol","to":"carta"}]
}
```

Chaves únicas de 1 a 100 caracteres ASCII alfanuméricos, hífen ou sublinhado. O tipo e a categoria usam a validação de NarrativeEndpoints. Campos opcionais eventAt com fuso e details seguem o contrato narrativo. POST /api/campaigns/{id}/interchange/preview devolve pacote e revisões. POST no sufixo confirm recebe package e decisions com key, revision e action (create, skip ou update). O servidor recalcula a identidade por campanha, autor e chave. A entrada nova é privada. O texto é tratado como conteúdo, sem execução. Somente registros privados do próprio autor e do mesmo tipo aceitam substituição explícita. Os vínculos novos exigem duas entradas novas. O lote é transacional.

GET /api/campaigns/{id}/interchange admite os parâmetros kind e zip. Exporta apenas registros visíveis e as relações internas ao recorte. Repetir o mesmo pacote preserva identidades. Exportar gera chaves baseadas nos IDs dos registros. Importar essa exportação de volta na origem pode criar registros novos. Não é backup. Não transporta fichas, NPCs, anexos, hierarquia de diretórios, ACL, comentários ou histórico. Verificar a prévia antes de confirmar.

## Publicações comunitárias e inventário de versões

A migration 20270101170000_CommunitySystemCatalog cria duas visões, uma função e um gatilho. A publicação elegível recebe uma única linha de referência imutável por versão em rpg_systems. Isso fornece a chave estrangeira exigida pelos vínculos existentes. O processo inclui edições públicas anteriores autorizadas e independe do número de consumidores. A retirada ou moderação interrompe a criação de novos vínculos independentes. A edição permanece utilizável dentro da campanha já vinculada e na ficha fixada. O Down remove a infraestrutura das publicações e mantém as linhas de referência. Não usar Down como procedimento rotineiro de retorno em produção.

### Registro de verificação

* Antes da implantação, consulta agregada de leitura no destino em NarrativeCollaboration encontrou 14 sistemas pessoais, sem linha sem proprietário. Agrupando por nome, descrição e JSONB sem a marca ManagedEdition, havia cinco estruturas, dois grupos repetidos e nove repetições além do primeiro registro de cada grupo. Três definições não tinham referências entre campanhas, versões arquivadas, NPCs ou projetos publicados. Esses números se sobrepõem.
* Comparação com os cinco recursos do release por SHA-256 de JSONB normalizado e igualdade estrutural, nome e descrição encontrou cinco idênticos, um equivalente somente após retirar a marca e oito sem correspondência segura. Uma campanha e três versões arquivadas referenciavam o primeiro grupo. Uma versão arquivada referenciava o equivalente. Arquivos históricos não equivalem ao número de personagens. Nenhuma consolidação de produção foi executada. Os 14 originais devem permanecer disponíveis.
* No ensaio de paranormal-edition-smoke, três projetos iniciais incluíam dois equivalentes e uma variante. Um equivalente foi renomeado. Após uma prévia obsoleta rejeitada, os vínculos de um projeto foram transferidos em duas confirmações, abrangendo duas campanhas e uma ficha. A variante e os IDs anteriores foram preservados.

A família comunitária usa ProjectId. A política de acesso considera elegíveis apenas versões de sistema completo públicas e reutilizáveis sem dependências. Conteúdo individual continua seguindo a aprovação de homebrews. Direitos por usuário, transferência de autoria de sistemas, composição de dependências e recuperação de vínculos em lote permanecem pendentes. Não liberar uma versão privada pelo simples conhecimento de seu UUID.
