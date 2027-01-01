# Crônicas · guia do espaço de trabalho

## Escopo e auditoria

A interface reúne o espaço pessoal, a administração da campanha e a consulta durante uma sessão. Angular continua usando os contratos HTTP existentes e as rotas de fichas especializadas. O servidor continua em ASP.NET Core e EF Core sobre PostgreSQL. A sala de transmissão permanece separada.

A revisão inicial encontrou ações de campanha fora de contexto, configuração e consulta na mesma página, formulários no fim de listas, dificuldade para identificar o personagem e controles diferentes para listas parecidas. Uma ficha privada que já estava nos favoritos podia aparecer no resumo de uma campanha. O dashboard agora aplica a política de leitura de fichas também a esses favoritos.

A ordem de trabalho foi corrigir leitura, nomes e estados, organizar a navegação, integrar as bibliotecas de fichas e referências, separar os fluxos de mestre e jogador e validar compartilhamento e persistência. As mudanças preservam as definições de sistemas e os modelos antigos. O domínio continua decidindo quais opções de Ordem são válidas. Não há uma etapa de escolha de alvos ou de resolução de dano em outra ficha.

## Fluxos e responsabilidades

| Área | Comportamento | Origem e persistência |
| --- | --- | --- |
| Navegação | O seletor troca de campanha. Ctrl + K abre a busca. Escape fecha as caixas de diálogo. Menu móvel e barra lateral compartilham os destinos. | O papel vem da campanha. Rotas com mudança de entidade recebem uma nova instância após a confirmação de saída. |
| Visão geral | Campanhas por papel, situação, sistema, favoritos, agenda, atividade, missões, fichas recentes e ações rápidas. | `/api/workspace`, `/api/dashboard` e `/api/workspace/sheets` aplicam escopo de usuário. |
| Fichas | Busca por nome e jogador, filtros de estado, sistema, campanha e vínculo, cartões ou lista, agrupamento por campanha, duplicação e arquivo. A criação abre pelo cabeçalho. | A lista usa resumos. Edição, favoritos de fichas, versões, importação especializada e transferências mantêm os serviços de personagens. |
| Ordem | Aba lembrada por ficha, perícias favoritas e treinadas, barra de carga, pesquisa, filtro e ordenação do inventário, ajuste manual com desfazer. | O renderizador de Ordem mantém a progressão, as condições, o catálogo autorizado, o guia e as rolagens existentes. Consulte a matriz de rastreabilidade. |
| Compêndios | Pesquisa por nome, categoria e fonte, tolerância a erros curtos de escrita e prévia. O seletor abre a busca na ficha escolhida. | O servidor pagina 24 referências por vez. O catálogo global é uma consulta aos catálogos do domínio. As permissões de aquisição continuam na ficha. Abrir uma referência não altera o personagem. |
| Campanhas | Visão geral, participantes e configurações em rotas próprias. Cor, capa externa HTTPS e ilustração vetorial de reserva. | O proprietário altera a capa. O navegador busca imagens externas sem enviar o endereço de origem. |
| Escudo | Largura, painel prioritário, seções ocultáveis, modo compacto e tela cheia. Consulta de ficha, notas, rolagens, documentos fixados, missões e busca de regras. | Os documentos fixados vêm da página de registros autorizados. A cópia de encontro começa em preparação com rodada reiniciada, iniciativa, condições e recursos da origem. Ameaças têm estado independente. Fichas associadas continuam compartilhadas. |
| Registros | Missões em lista ou Kanban com objetivos, sessões agrupadas por data, cronologia, datas fictícias, pastas, etiquetas, filtros e reaproveitamento como modelo privado. | O corpo permanece texto. O editor aceita um subconjunto de Markdown e renderiza com interpolação Angular. Detalhes complementares são opcionais em registros legados. |
| Colaboração | Grupos com jogadores e personagens, prévia do que é compartilhado, comentários e anexos. | A associação de personagem ao grupo serve para organização. Somente a associação do usuário concede leitura do grupo. |
| Bibliotecas e ajuda | Revisões de sistemas, avisos de duplicação, favoritos de homebrews, artigos, atividades, transferências e primeiros passos para jogador e mestre. | Serviços existentes de publicação, denúncia, moderação, versões e migração. A ajuda fica disponível sem interromper a entrada. |

## Interface e preferências

`web/src/workspace.scss` concentra cores, densidade, tipografia, controles e adaptações de tela. `layouts/ui.ts` fornece ícones de traço e capas. A paleta escura segue o carvão e o rosa do projeto. A variante clara usa destaque mais escuro para manter a legibilidade.

`Workspace` guarda tema, densidade, redução de movimento, apresentação das listas, favoritos locais, referências recentes e layout do escudo no navegador, sob uma chave por conta. Esses itens podem mudar entre dispositivos. A preferência de cor da conta e os favoritos de fichas continuam usando o backend. A lista recente de navegação é limitada aos destinos disponíveis. Não há cache offline novo de documentos ou anexos privados.

## Dados, visibilidade e recuperação

- A leitura de registros usa `NarrativeEndpoints.Visible`. Registros pessoais exigem autoria, vínculo com a campanha e visibilidade pessoal. O público de grupo inclui mestres e os usuários do grupo. A prévia pagina em grupos de 50 os títulos visíveis tanto para o mestre quanto para o jogador ou espectador. Ela exclui registros pessoais.
- A mudança de público inclui comentários e anexos. Alterar uma missão oculta para público de grupo ou campanha torna a missão disponível. Uma pista guardada passa a descoberta. Para manter um segredo, guarde-o em um registro separado e restrito.
- Os anexos aceitam PNG normalizado de até 1 MiB e TXT UTF-8 de até 100.000 bytes. Há limites de oito arquivos por registro e cem por autor. A leitura individual valida a associação ao registro, exige autorização e desabilita o cache. A exportação da conta inclui metadados de anexos. O arquivo binário é baixado separadamente.
- Escritas concorrentes com revisão obsoleta recebem conflito. O autor pode rever até 20 versões anteriores e carregar uma versão no editor sem restaurar automaticamente as permissões antigas. Anexos e comentários ficam fora das versões de texto. A edição de uma anotação pessoal já criada no diário tem salvamento automático após uma pausa. Registros novos ou compartilhados exigem confirmação explícita.
- Os scripts de atualização e a ordem de aplicação estão no [guia SQL](architecture/releases/README.md). Use [os comandos de validação](TESTING.md) antes de atualizar uma instalação.

## Matriz de validação

| Cenário | Onde reproduzir |
| --- | --- |
| Busca paginada, acentos, inversão de letras, categoria e coleção vazia | testes de arquitetura .NET |
| Fórmulas e limites das regras, progressão e VD | testes de regras .NET e matriz de rastreabilidade |
| Dados legados, cadeia completa de migrações, scripts repetidos, concorrência e restauração | testes de persistência com PostgreSQL descartável |
| Campanha e ficha, grupos, visibilidade direta e indireta, comentários, anexos, versões e dados de sessão | scripts/workspace-smoke.mjs |
| Alpha & Ômega, rascunho, especialização e evolução, seleção pelo compêndio, exportação, escudo e turnos | scripts/paranormal-guide-smoke.mjs |
| Configuração da campanha, edição de regras, equipamentos, rituais e cenas | cenários paranormal-rules, paranormal-inventory, paranormal-ritual, paranormal-progression e paranormal-scene |
| Conteúdo comunitário, imagens e compartilhamento | scripts/community-privacy-smoke.mjs |
| Versões e migração assistida de fichas | scripts/character-migrations-smoke.mjs e scripts/system-sheet-updates-smoke.mjs |
| Acesso por teclado, retorno de foco, falha de sessão, erros HTTP e proteção de rascunhos | web/quality-browser.mjs e web/character-management-browser.mjs |
| Campanhas com texto longo, convites e ações em 320, 390, 768 e 1440 px | web/visual-audit.mjs com AUDIT_FILTER=campaign e opção --strict |

As imagens de inspeção e os logs de teste ficam fora do controle de versão. Os registros usados nos testes são sintéticos. Alguns cenários montam o estado inicial e verificam os valores finais por HTTP. A verificação em navegador usa o build de produção, a API em loopback e o banco isolado. A auditoria visual estrita também exercita respostas simuladas para casos de borda.

## Resultado da rodada local

As compilações de produção do Angular e da API em Release passaram. A saída inicial do Angular ficou em 666,51 kB, com transferência estimada de 164,28 kB pelo compilador. ESLint, TypeScript, a verificação de plugins, os testes de qualidade, arquitetura, proxy e rotas da aplicação passaram. As suítes .NET de regras, arquitetura e persistência passaram, incluindo aplicação idempotente e reversão das migrações em PostgreSQL descartável.

No Chromium, o teste de espaço de trabalho percorreu 25 páginas em dez larguras e produziu 50 capturas de 320 e 1440 px. O teste visual estrito de campanhas passou em 32 combinações de cenário e largura. A inspeção levou a ajustes no escudo para telas pequenas, no carregamento de participantes e nas capas de reserva.

O teste adicional em scripts/personal-workspace-smoke.mjs detectou a disputa pela mesma chave de histórico em duas gravações simultâneas. A correção bloqueia a linha do registro antes de conferir sua revisão. Três repetições independentes confirmaram uma gravação, um conflito HTTP 409 e apenas uma cópia da versão anterior por alteração. O cenário com duas contas também confirmou a retirada de acesso aos comentários e arquivos após a remoção do grupo, a restauração de uma versão do diário e a revelação de uma pista em navegador.

## Limites da entrega

Esta revisão cobre parte dos requisitos da reformulação. Ainda há trabalho nas áreas a seguir.

- O catálogo global prioriza Ordem 1.3. Faltam indexação de todas as categorias e sistemas personalizados, páginas próprias de detalhe, referências relacionadas completas e importação seletiva direta para uma campanha. A ficha decide quais atos de aquisição estão disponíveis.
- Os modelos existentes de fichas, progressão e suplementos continuam sujeitos à [matriz de rastreabilidade](RULES_TRACEABILITY.md). Os testes não demonstram cobertura de todas as combinações de origens, trilhas, exceções e materiais. A importação e a exportação variam por renderizador.
- O calendário agrupa datas e o Kanban agrupa estados na página carregada. Datas fictícias e intervalos aceitam texto, sem cálculo de calendários próprios. Responsáveis, presença e dependências de missões ainda são texto. Referências navegáveis usam os vínculos narrativos e de enciclopédia existentes. Faltam vínculos tipados universais, menções com notificações e editor rico completo.
- A prévia é restrita aos registros narrativos. Papéis personalizados, painéis para toda aprovação e convite pendente, histórico completo de revelações por indivíduo e notificações de todos os eventos não foram implementados. Convites por link não identificam um destinatário antes da entrada.
- O escudo permite mudar o primeiro painel e a largura principal. Ainda faltam grade inteiramente livre e vários layouts nomeados. A biblioteca de NPCs continua vinculada à campanha. Faltam arquivo próprio de NPCs, vínculos completos entre encontros, sessões e locais e organização de todas as ameaças por etiquetas.
- A ajuda é opcional. Ainda faltam a campanha demonstrativa, o conjunto de exemplos, o canal interno de suporte e o histórico de lançamentos na interface. Não há nova PWA. Alguns componentes antigos mantêm estilos próprios, e os resumos de campanhas e fichas ainda são filtrados no cliente. A verificação de larguras não certifica WCAG 2.2 AA nem cobre todos os leitores de tela, temas, níveis de zoom e diálogos.


## Ajustes de usabilidade nas fichas

A ficha de Ordem usa as cores do tema compartilhado e oferece edição pelo cabeçalho. Os recursos mostram nome, valor atual, máximo e saldo baixo. O modo de sessão é uma preferência local por personagem. Em celulares, ele mantém os três recursos lado a lado e preserva o acesso a atributos e defesas. O seletor de seção complementa as abas. Os filtros de perícias podem ser limpos em uma ação. A edição da identificação organiza os campos em colunas.

A auditoria de navegador cobre temas claro e escuro, consulta, edição, navegação por abas e persistência do modo de sessão. Os cenários usam respostas de teste e não alteram campanhas reais. As regras e os contratos da API não foram modificados nesta revisão.


## Segunda auditoria — continuidade

Confirmados Angular 21, TypeScript 5.9, .NET 10, EF Core 10 e Npgsql/PostgreSQL. Domain contém regras, Application os casos de uso, Infrastructure a persistência e Features os adaptadores HTTP. O inventário de fluxos e os limites anteriores permanecem aplicáveis. A versão do servidor PostgreSQL de produção não foi consultada.

A navegação apagava a campanha em toda mudança de rota e mostrava links pessoais enquanto aguardava a API. A correção preserva o contexto da mesma campanha e oferece espera limitada, erro e nova tentativa. O modo sessão móvel ocultava atributos e defesas, que agora permanecem acessíveis. Aplicar máximos básicos substituía personalizações sem confirmação. A revisão agora compara máximos atuais e calculados pelo domínio e confirma a substituição, informando a redução dos saldos acima dos novos limites. Não houve mudança de fórmulas, API, migrations ou campanhas reais.

O escopo integral permanece em andamento. Este checklist deve orientar as próximas execuções, com implementação ou evidência adicional para cada item aberto.

- [x] Ler AGENTS, arquitetura de regras, rastreabilidade, testes e histórico.
- [x] Confirmar stack e examinar rotas, busca, navegação e progressão.
- [x] P0 corrigir contexto de campanha, espera e recuperação.
- [x] P0 comparar máximos e confirmar substituição de personalizações.
- [x] P1 preservar atributos e defesas no modo sessão móvel.
- [ ] P0 completar auditoria de permissões, autosave, concorrência e recuperação com PostgreSQL descartável.
- [ ] P0 conferir perfil explícito de Alpha & Ômega, sem editar a campanha real.
- [ ] P1 completar diagnóstico de valores derivados e proveniência dos modificadores.
- [ ] P1 busca aproximada categorizada na command palette e busca contextual autorizada.
- [ ] P1 evoluir wizard, seletores, rituais, habilidades, inventário, condições e progressão.
- [ ] P1 ampliar escudo modular, ameaças, encontros e consulta sem editor.
- [ ] P1 conferir integralmente Guia e Estudos contra as fontes autorizadas.
- [ ] P1 ampliar missões estruturadas, sessões, grupos, prévia e relacionamentos.
- [ ] P2 compêndio, integração com fichas, versões e homebrews.
- [ ] P2 importação com prévia, exportações, templates, notificações e aprovações.
- [ ] P2 consolidar diário, cronologia fictícia, enciclopédia e revelações.
- [ ] P3 verificar densidade e temas em toda a aplicação, teclado, zoom e leitores de tela.
- [ ] P3 executar os quatro cenários completos em todas as larguras solicitadas.
- [ ] P3 medir desempenho com campanhas grandes.

Validação desta rodada usa npm run test:architecture, npm run test:quality, npm run test:plugins, npm --prefix web run lint, npm --prefix web run build, TypeScript sem emissão, build da API e Chronicles.Rules.Tests. A auditoria visual executa web/visual-audit.mjs --strict com AUDIT_FILTER e AUDIT_WIDTHS. Os cenários de navegador usam respostas isoladas de teste. Para integração real, seguir docs/TESTING.md com banco descartável. Logs e imagens locais ficam em .quality-local. Esses testes não certificam a entrega integral, a curadoria de todos os suplementos ou conformidade WCAG.

Resultado desta rodada: build Angular, build da API sem avisos, lint, TypeScript, 12 testes de arquitetura JavaScript, 10 testes de qualidade, validação dos cinco templates/plugins e suíte .NET de regras passaram. Navegação com API atrasada passou em 390 e 1440 px. Modo sessão passou em 360, 390, 768, 1024, 1280, 1440, 1920 e 2560 px. A captura móvel foi inspecionada. Logs audit2-*.log e capturas audit2-session e audit2-navigation estão em .quality-local. Não foram executados nesta rodada PostgreSQL descartável, testes de persistência ou os quatro cenários completos. As alterações permanecem locais, sem publicação desta rodada.

## Terceira auditoria de 01/01/2027

Checklist de continuidade a partir de `cb29bcd`. A classificação cobre o requisito completo. Os recortes validados aparecem com a respectiva evidência. Não há certificação WCAG ou validação em produção.

| Itens | Estado | Evidência e próximo trabalho |
|---|---|---|
| 1–6 | Parcial | Histórico, rotas, contratos e suíte revisados. Manter a separação entre rolagens e consequências manuais. VTT não se aplica. OBS permanece separado. |
| 7.1–7.3 | Implementado e validado | `web/visual-audit.mjs` cobre modo sessão após recarregar, estado do botão, foco na confirmação, cancelamento, erro e quebra de textos em vínculos. |
| 7.4 | Validado no commit 6c258d5 | [CI](https://github.com/Kilop206/Cronicas/actions/runs/53146648078) com navegador, integração, arquitetura e banco. Conferir cada revisão posterior separadamente. |
| 8 | Parcial | Deslocamento de criação livre e fixação explícita de máximos. Faltam composição completa, resistências e revisão assistida dos zeros antigos. |
| 9 | Parcial | Perfil Alpha & Ômega, comparação e JSON. A aplicação grava a campanha por revisão. Biblioteca local, falta sincronizar. A causa na campanha real permanece desconhecida. |
| 10 | Parcial | Catálogo compartilhado e comparação de variantes. Ver DATA_MIGRATION. Faltam ciclo comunitário completo e notas de variantes. |
| 11 | Parcial | Reconexão, estado desatualizado e contingência no escudo. Expandir ensaios de expiração, atraso e reordenação de eventos. |
| 12–14 | Parcial | Estilos comuns, densidade, navegação contextual e retorno. Revisar páginas legadas e transições com rede lenta. |
| 15 | Parcial | Destaque remoto, demais preferências por conta neste navegador. Falta política de conflitos entre dispositivos. |
| 16–17 | Parcial | Chromium e navegação por teclado em fluxos selecionados. Faltam zoom, leitores de tela e auditoria completa de contraste. |
| 18–20 | Parcial | Dashboard, favoritos, sessões e atalhos existentes. Pendentes reordenação de widgets, demonstração isolada e filas consolidadas. |
| 21–23 | Parcial | Sessão compacta, recursos, atributos e defesas no celular. Completar fixação e detalhamento por fonte das perícias. |
| 24–26 | Parcial | Armas vinculadas, ações e catálogos existentes. Completar biblioteca de habilidades, seletores paginados e fórmulas documentadas. |
| 27 | Dependente de referência | Confirmar relações e propriedades de Tenebris na edição utilizada antes de estender o modelo. |
| 28–30 | Parcial | Inventário, condições e progressão. Faltam controles de recipientes, exceções, combinação integral de regras e estados temporários. |
| 31–33 | Parcial | Etapas e resumo de Ordem. Faltam revisão de mudanças por etapa e seletores compartilhados em todos os sistemas. |
| 34–36 | Parcial | Imagens da ficha, rascunho local e revisão de criação. Faltam recorte no assistente, rascunho remoto e ciclo de aprovação granular. |
| 37–41 | Parcial | Ver RULES_TRACEABILITY. A conferência capítulo por capítulo e a precedência de todas as extensões continuam abertas. |
| 42–47 | Parcial | Motor e registros de Estudos, Amalgamado, dano, hordas e VD. Faltam cruzamentos integrais, telas por módulo e confronto de todas as tabelas. |
| 48–50 | Parcial | Criação e modelagem de ameaças na campanha. Biblioteca pessoal independente e comparação abrangente pendentes. |
| 51–53 | Parcial | Visão contextual e prévia narrativa paginada. Faltam papéis arbitrários e perspectiva de participante em todas as áreas. |
| 54–59 | Parcial | Sessões, missões, referências, enciclopédia, cronologia e diário existentes. Completar presença, dependências, hierarquias, calendários e recuperação. |
| 60–63 | Parcial | Visibilidade e anexos existentes. Faltam novos formatos seguros, cotas, visualizador e operações em lote. |
| 64–68 | Parcial | Layouts locais nomeados, três painéis reordenáveis, recursos, iniciativa, rolagens e relógios. Faltam sincronização, fixação e granularidade por painel. |
| 69–73 | Parcial | Compêndio de Ordem e homebrews existentes. Faltam indexação completa dos demais sistemas, aquisição e dependências seletivas. |
| 74–78 | Parcial | Intercâmbio narrativo v1 em Documentos. Ver DATA_MIGRATION. Faltam campanha completa, pastas, anexos, entidades mecânicas e mesclagem. |
| 79–81 | Parcial | Impressão e histórico existentes. Faltam revisão de todos os renderizadores, modelos pessoais e restauração ampla. |
| 82–83 | Parcial | Notificações existentes. Faltam agrupamento, eventos de aprovação e fila transversal do mestre. |
| 84–89 | Parcial | Controle de revisões, revogação, reconexão e códigos. Completar matriz de concorrência e permissões, provedor simulado, medições e contingência. Manter segredos online. |
| 90–92 | Parcial | Ajuda e feedback existentes. Pendentes histórico voltado ao usuário e cobertura de artigos e fluxos. |
| 93–98 | Parcial | Ver TESTING. Os testes sintéticos não cobrem todos os passos de cada persona, campanhas completas ou todos os dispositivos. |
| 99–103 | Parcial | Continuar P0 com migração e revisão de dados, P1 com regras e criação, P2 com mestre e intercâmbio, P3 com colaboração e P4 com acessibilidade e desempenho. |
| 104–108 | Parcial | Registrar a revisão testada, falhas e evidência a cada etapa. A autorização para implantação não inclui consolidar vínculos de campanhas reais nem enviar e-mails de teste. |
