# Auditoria de Ordem Paranormal no Crônicas

Revisão local de 30 de dezembro de 2026. Entrega parcial. O trabalho abrange o código deste repositório e uma base de testes descartável. Os cenários de aceitação usaram somente contas descartáveis. O registro de publicação é separado desta avaliação funcional.

## Diagnóstico

- O formulário geral criava uma ficha com 10 em todos os saldos e máximos por meio de `emptyCharacter()` em `studio-pages.ts`. A classe descritiva e o identificador usado nas fórmulas podiam divergir. O deslocamento sem preenchimento podia ficar em zero. Esses caminhos reproduzem o sintoma da auditoria. Não é possível atribuir a história da ficha publicada a um registro de teste, edição antiga ou ajuste individual sem consultar esse registro.
- Havia uma segunda tabela de recursos no Angular. As mudanças de classe no modo de edição e as sugestões de progressão não compartilhavam uma única leitura. O cadastro genérico ignorava a distribuição inicial e as perícias.
- O seletor tratava como equivalentes sistemas com o mesmo modelo e versão, mesmo após personalizações. A lista não destacava as revisões de cada cópia.
- O compêndio concentrava armas, equipamentos, munições e rituais. A consulta de origens dependia da distribuição de atributos. Faltavam vínculos estruturados entre poderes gratuitos, poderes de classe, marcos e trilha.
- No teste móvel, a barra de rolagens pôde cobrir uma escolha expandida. Avisos de associação de sistema entregues após a abertura também podiam recriar o editor e perder filtros e modificadores circunstanciais.
- O escudo já consultava recursos, encontros, documentos e dados. Abrir o personagem exigia sair da página. No ambiente de teste, uma requisição JSON malformada podia resultar em 400 sem o corpo de validação esperado.

## O que mudou

### P0

1. A definição mantida pelo Crônicas continua no catálogo de modelos com identificador `ordem_paranormal`, edição 1.3. O seletor compara campos, valores, layout, metadados, efeitos e modelos de NPC para diferenciar a base das personalizações. Revisão e trecho do identificador distinguem cópias pessoais. Nenhuma foi excluída ou mesclada.
2. O painel de campanha ganhou restrições de classe e equipamento, permissão de criação livre, opções de Estudos e preenchimento editável para Alpha & Ômega. O teto inicial é diferente do teto de progresso. A publicação da configuração usa a revisão da campanha.
3. `ParanormalIdentity` mantém o identificador mecânico e o rótulo em sincronia. O domínio calcula as referências de recursos. O formulário livre conserva seus padrões manuais. Na criação guiada os valores são derivados da distribuição, da classe e dos benefícios implementados. Uma alteração posterior de referência não substitui automaticamente máximos personalizados.
4. O assistente agrupa as escolhas em dez etapas. A API calcula a prévia e valida novamente ao criar. Há rascunho local, revisão das escolhas, proficiências, atribuição de treinamento, vagas de poder, afinidade, rituais e equipamento. O jogador pode postergar escolhas opcionais. A ficha e os itens são gravados na mesma transação.
5. O compêndio inclui 81 trilhas, incluindo as três de Sobrevivente, e 210 poderes catalogados entre as três fontes de personagens. As habilidades conhecidas de cada trilha são exibidas por marco. As listas filtram fonte, classe, configuração e restrições aplicáveis. A quantidade disponível na campanha depende dessas escolhas. Os totais de catálogo não medem cobertura de efeitos.
6. A prévia de evolução usa o comando do motor sem gravar a ficha. Mostra recursos, atributos, treinamento, benefícios e vagas de ritual. Os registros distinguem concessões gratuitas e marcos de classe. A mudança de nível ou exposição não consome concessões. A seção de habilidades mostra as escolhas vinculadas.
7. A ferramenta existente do Guia compara agora também o VD selecionado, atributos e bônus dos ataques e parâmetros da Presença Perturbadora. As referências do guia experimental são sugestões editáveis. As tabelas e a interpolação existentes foram preservadas.

### P1 e P2

- A ficha concentra a seleção de classe na identidade. O painel apresenta PD quando configurado, Defesa com proteção e escudo, bloqueio e referências de recursos. A perícia pode usar outro atributo numa rolagem. O grimório inclui filtro por círculo junto dos filtros de fonte e elemento.
- As armas selecionadas na criação geram uma linha por referência compatível. Os perfis de inventário aceitam equipamento em uso e maldições. O domínio valida compatibilidade, elementos, categoria e aprovação nas referências conhecidas. Nenhuma das novas rolagens precisa de alvo ou aplica consequência.
- Estudos recebeu 420 referências adicionais em 24 categorias, incluindo dispositivos, tratamentos, implantes, enxertos, substâncias, traumas e ações de interlúdio. A ficha registra um saldo por referência ativa. Equipamentos e maldições de Estudos também aparecem no inventário. Os controles não estabelecem o resultado narrativo. Saturação não foi incluída.
- O escudo permite pesquisar agentes, consultar NPCs, escolher o primeiro painel e abrir o renderizador de Ordem na própria página. O mestre pode ajustar recursos com a versão vigente. O editor compara a identidade da definição antes de recarregar ao receber um aviso de troca de sistema.
- A resposta de erro para JSON malformado passa pelo manipulador de validação da API. O backend verifica acesso, campos reservados, concessões e revisões. A revisão de segurança se limitou aos fluxos testados abaixo.

### Revisão complementar

- A busca paginada de permissões e aprovações aceita nome, código e fonte, com edição avançada de identificadores. Corrigida a atualização assíncrona das configurações no Angular.
- As 26 origens do livro têm habilidade de referência. Desgarrado, Policial, Universitário e Vítima aplicam bônus estruturados quando a escolha é registrada. Transcender em vaga de classe registra o marco e desconta o ganho de SAN. As concessões gratuitas usam registros separados.
- Sobrevivente tem recursos, treinamento, limite inicial de equipamento, estágios e trilhas próprios. O teste percorreu Durão até o estágio 5 e o aprendizado de ritual por Esotérico. O navegador confirmou PV 10, PE 4, SAN 8 e PD 6 com VIG e PRE 2 no estágio 1.
- Lesões e Inspiração Resoluta têm rolagens sem alteração de ficha. A contagem de munição exibe capacidades e permite registrar, gastar e repor o saldo de Pontaria. Ataque, dano e crítico preservaram o saldo 12. A API rejeitou alteração concorrente. Rajada e recarga dependem de confirmação manual.
- No escudo, o mestre pode preencher a iniciativa de um agente com uma rolagem restrita aos mestres. A inclusão permanece explícita. O teste criou um encontro, avançou e voltou de rodada, verificou a iniciativa persistida e rejeitou jogador, turno desatualizado e recuo além do início.
- A publicação de Ordem admite oito categorias de conteúdo avulso, pacote ou suplemento. Créditos, custos, ações, condições e efeitos são referências de consulta. A cópia particular preserva a autoria e o vínculo com a versão importada. A campanha mantém os IDs públicos selecionados mesmo após nova publicação. Uma retirada pode tornar a referência indisponível.

## Arquitetura e dados

Angular usa os contratos de criação e avanço. Os adaptadores HTTP encaminham as opções, prévia e confirmação de criação para `GuideAgent`. `ReadCharacterRules` fornece catálogo e prévia de progresso. As regras ficam em `Chronicles.Domain`. `EfCharacterWriteStore` e `EfCharacterInventoryStore` mantêm as operações de persistência. A revisão de dependências cobre a separação das camadas.

A migração 20261230153000_IndividualHomebrew adiciona ContentKind opcional e permite versões privadas em homebrew_releases. As linhas existentes mantêm tipo nulo. A reversão aborta se houver conteúdo avulso ou privado. O [SQL de publicação](architecture/releases/individual-homebrew-up.sql) foi executado duas vezes na base de teste. As propriedades adicionais usam JSON de configuração, estado reservado da ficha e perfil de inventário com campos opcionais. Campos ausentes preservam compatibilidade. Nenhuma ficha antiga foi recalculada em lote. O teste de PostgreSQL aplicou e reverteu migrações na base descartável. A migração assistida, a prévia de diferenças, a fixação de versão e o histórico existentes continuam disponíveis. Consulte [migração](DATA_MIGRATION.md).

## Recursos preservados

A implementação reaproveita os modelos genéricos, a ficha livre, os renderizadores, a rolagem de dados, os lançamentos manuais, a biblioteca de NPCs, as instâncias de encontro, o histórico e as permissões. A campanha continua com diário, missões, documentos e universos. As rotas de transmissão, chat, retratos, tokens e OBS não foram removidas. A verificação de sinalização e dados de OBS não cobre uma live real. Não foi acrescentado recurso de VTT.

## Referências

O inventário de fontes, as edições, páginas, seções, arquivos de implementação e testes estão na [matriz](RULES_TRACEABILITY.md). Foram usados o livro básico e Sobrevivendo ao Horror 1.3, Estudos na revisão de 27/12/2026 e o Guia v0.2 experimental. As indicações de página de Estudos correspondem à cópia local quando há correspondência. O documento online é a referência para conteúdo revisado. O repositório recebe identificadores, dados mecânicos e referências de consulta. Os materiais de origem permanecem fora da distribuição.

## Aceitação e evidências

Os números seguem os cenários solicitados. Cada linha registra o que foi exercitado. Um teste bem-sucedido de uma operação não certifica todas as variantes do respectivo capítulo.

| Nº | Fluxo exercitado | Resultado e verificação |
| --- | --- | --- |
| 1 | Combatente | NEX 5%, VIG 2, PRE 2. A leitura após a criação devolveu PV 22, PE 4 e SAN 12, com três proficiências. |
| 2 | Especialista | Com os mesmos parâmetros, PV 18, PE 5 e SAN 16, com duas proficiências. |
| 3 | Ocultista | NEX 65%, VIG 2, PRE 2 e AGI 2. A API e o banco preservaram PV 62, PE 78, SAN 80, Defesa 12 e deslocamento 9 m. |
| 4 | Sobrevivendo ao Horror | Especialista com Repórter Investigativo e Bibliotecário, NEX 10%, saldo de PD consultado após gravação. |
| 5 | Alpha & Ômega | Nível 14, patente Oficial de Operações, NEX 65%, PV 66, PE 84 e SAN 87 com os atributos do teste. Duas concessões gratuitas e uma vaga de classe ocupada. NEX 66% e Transcender como poder de classe recusados na criação. A seleção das opções não prova a execução de todos os módulos. |
| 6 | NEX | A prévia de 5% para 10% não gravou. O avanço liberou o nível 2 e referência de PV 28. O teste com Tropa de Choque confirmou 30 PV e bloqueio 7. |
| 7 | Experiência | O mestre avançou do nível 14 ao 15 mantendo NEX 65%. Uma exposição posterior elevou o NEX a 66% sem apagar as escolhas. |
| 8 | Estudos | Paramédico, Cirurgião, Bagagem de Mão e duas concessões paranormais. Há consulta posterior no compêndio. O teste de implante e enxerto obteve carga 3 para limite 5. Duas mutações de grau 3 produziram instabilidade 6 e DT 20. O jogador não conseguiu conceder mutação. |
| 9 | Equipamento | Faca com Cruel e Dente de Serra na categoria III. A API recusou combinações incompatíveis. Microdrone com 4 PV gravados e 6 recusados. |
| 10 | Recursos e Defesa | Capacidade 5 com FOR 1, proteção leve e escudo somaram 7 à Defesa. Sangue de Ferro e Potencial Aprimorado deram referências de 94 PV e 98 PE ao agente de nível 14. |
| 11 | Dados | Testes de atributo, perícia, ataque, crítico e rituais. Atributo circunstancial −2 gerou 4d20kl1+2 em Acrobacia sob carga e 4d20kl1+7 em Enganação. O histórico e a revisão foram conferidos. |
| 12 | VD | Ameaças com VD 100 e 250 na integração. O teste de domínio percorreu os 1.001 valores de 0 a 1000, comparou âncoras e faixas e a API recusou 1001. Não foram criadas 1.001 fichas. |
| 13 | Encontro | Criação, participantes repetidos de uma ameaça, independência de estados, fases, adaptação e horda com preservação do modelo. |
| 14 | Escudo | O mestre abriu a ficha de Ordem, consultou poderes e alterou PV. A preferência do primeiro painel sobreviveu ao recarregamento. |
| 15 | Permissões | Leitor, editor, dono, mestre, jogador, espectador, transferência e revogação via HTTP e SignalR. Conferidos favoritos, notas, OBS e acesso fora do escopo. |
| 16 | Restauração | Revisões anteriores, isolamento de dados privados e conflitos cobertos pelos testes de ciclo de vida, sistemas e persistência. |
| 17 | Exportação | O Chromium baixou o JSON, reimportou o arquivo com o nome alterado na mesma ficha e verificou os três poderes. A impressão incluiu o poder conferido e produziu um PDF. Não foi verificada a fidelidade visual de todas as páginas nem a transferência completa dos itens para outro sistema. |
| 18 | Migração | Revisão sem escrita, permissões, tipos, campos preservados, destino alterado, confirmação concorrente, reversão e versão fixa. Testes com definições de teste e PostgreSQL descartável. |
| 19 | Concorrência | Com jogador e mestre autenticados separadamente, a mudança de 66 para 65 PV apareceu na outra janela. Uma gravação com versão velha recebeu HTTP 409. O saldo permaneceu em 65. |
| 20 | Responsividade | Fluxo guiado no Chromium e verificação de largura da revisão em 390, 768 e 1440 px, além de navegação móvel nas abas de Ordem. Sem testes em dispositivos físicos, Safari ou leitor de tela. |
| 21 | Demais sistemas | Cinco modelos e suas fórmulas representativas, testes de domínio de vários sistemas e integração HTTP com Feiticeiros & Maldições. Não houve campanha completa em cada renderizador. |
| 22 | Resolução manual | Os testes de ataque, dano e ritual compararam os estados antes e depois da rolagem. A rolagem não exigiu alvo ou aplicou consequências nos casos testados. |

### Execuções locais

- Compilação da API .NET 10 e build de produção do Angular. Lint do frontend, 12 testes de arquitetura em JavaScript, cinco modelos em `test:plugins` e rastreio individual de 163 rituais.
- `Chronicles.Rules.Tests`, `Chronicles.Architecture.Tests` e `Chronicles.Persistence.Tests`. A suíte relacional usou PostgreSQL descartável. As origens da API e do frontend de testes foram de loopback.
- `scripts/paranormal-guide-smoke.mjs` concentra a integração dos cenários 1 a 11, 14, 17, 19 e 20. `paranormal-rules`, `paranormal-progression`, `paranormal-inventory`, `paranormal-ritual`, `paranormal-scene` e `system-sheet-updates` exercitam as demais regras e regressões relacionadas.
- Testes HTTP `character-assets`, `character-companions`, `character-lifecycle`, `character-migrations`, `character-systems` e `character-writes`. Complementos `community-privacy`, `personal-workspace`, `sheet-events`, `room`, `fm` e `campaign-associations`. Os nomes abreviados correspondem a `scripts/<nome>-smoke.mjs`.
- Em `scripts/paranormal-content-smoke.mjs` passaram a publicação por formulário no celular, a preparação da próxima versão, a consulta, a cópia privada, o bloqueio de terceiros, o pacote com dependência e a preservação da versão aprovada. Foram corrigidos seletores de teste, atualização do painel de regras e a ordem de execução do SQL na suíte de persistência.
- Houve falhas intermediárias nos testes de rolagem favorita e seleção do compêndio. As repetições passaram após as correções de rolagem da página e recarga do editor. A última verificação de Estudos repetiu a criação guiada e o grimório. As demais suítes foram executadas durante o desenvolvimento. Instruções de execução em [TESTING.md](TESTING.md).

## Limites e trabalho restante

**P0.** A base canônica continua sendo um modelo do Crônicas que o usuário pode copiar. Não há limpeza automática de cópias, distribuição central de versões de todos os conteúdos ou migração em lote. O rascunho depende do navegador. O modo livre continua permitindo valores genéricos. A seleção em campanha ainda utiliza identificadores em algumas restrições. Faltam uma fila completa de exceções aprovadas, critérios de precedência por regra de homebrew, a cobertura de todas as regras opcionais, a transição de Sobrevivente para agente e parte das escolhas de Esperto e dos efeitos condicionais. A seleção das três classes e de poderes não cobre todas as exceções, casos especiais de Transcender e Aprender Ritual, benefícios de origem, versatilidade, afinidade e restrições narrativas. Os registros de trilhas incompletos na fonte não foram preenchidos com valores inventados. O controle de PD não substitui todos os usos de PE e SAN.

**P1.** O histórico registra marcos das escolhas implementadas. Não há reconstrução de aquisições antigas nem simulação de todos os efeitos da progressão. O inventário e a linha de ataque gerada não têm vínculo bidirecional permanente. A cobertura de modificações, maldições e efeitos condicionais continua parcial. O grimório não implementa todas as formas e efeitos de cada ritual. A biblioteca e o Guia de ameaças existentes não foram certificados em todas as variantes, no compartilhamento e na reutilização entre campanhas.

Os registros de Estudos são auxiliares. Carga corporal, adaptação, rejeição, infestação, conflito e PV dos modelos têm cálculos ou controles específicos. Compatibilidade anatômica, montagem, limitações por região, tratamento completo, programação, anomalias, cenas de invasão, pontos vitais, combate montado, veicular, aéreo e submerso, destruição ambiental e demais efeitos não têm cobertura integral. Em fichas sem distribuição inicial registrada, o sistema omite limites que dependem de Vigor permanente. O estado versionado ainda tem limite de 100 indicadores por ficha.

O escudo permite escolher a primeira coluna, sem disposição arbitrária de todos os painéis. Faltam integração completa com missões e histórico da sessão, operações avançadas de iniciativa e validação de todas as reconexões. A consulta integrada usa o renderizador de Ordem. Os outros modelos mantêm o acesso ao editor. Referências bidirecionais e visibilidade individual por registro de campanha continuam parciais.

**P2.** A publicação comunitária existente preserva versões, dependências, cópias e moderação. A consulta e a cópia privada de conteúdo avulso não instalam efeitos mecânicos na ficha. Faltam integração de seletores, resolução de conflitos por regra e instalação das dependências. Permanecem pendentes o transporte integral dos módulos entre fichas, a validação visual de todos os PDFs, a revisão completa de acessibilidade, atalhos, paginação no servidor para todos os catálogos e auditoria independente de segurança. Não há evidência para declarar paridade integral com o antigo C.R.I.S.
