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
