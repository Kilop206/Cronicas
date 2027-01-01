# Rastreabilidade de regras de Ordem Paranormal

## Fontes

| Chave | Material autorizado | Localização usada |
| --- | --- | --- |
| OP | Ordem Paranormal RPG, Livro de Regras v1.3 | `referências/ordem-paranormal-rpg-v1-3-lyfxjj.pdf`, 332 páginas PDF. A numeração impressa indicada abaixo começa dez páginas após o início do PDF. |
| SH | Sobrevivendo ao Horror v1.3 | `referências/sobrevivendo-ao-horror-v1-3-1.pdf`, 226 páginas PDF. |
| EO | Estudos do Outro Lado | Revisão do Google Docs modificada em 27/12/2026 às 17:08 UTC. Os títulos das seções identificam as regras conferidas nessa revisão. As referências a páginas PDF indicam a cópia local de 185 páginas. [Documento autorizado](https://docs.google.com/document/d/1qayPbnAQlhpE_qmTHqCq6KHw9Q-wJXtivVdDC_LnS0M/edit) |
| G | Guia de Criação de Ameaças, v0.2 experimental | `referências/Guia_de_Criacao_de_Ameacas.pdf`, 12 páginas. Considerado homebrew. |

O inventário registra regras verificadas e lacunas por seção. Cada ritual tem referência de edição e página em `ritual-catalogue.json`. Ainda falta decompor todos os catálogos e capítulos em regras individuais. Os estados aceitos são Implementada, Parcialmente implementada, Não implementada, Não aplicável ao ambiente digital e Dependente de esclarecimento. Uma regra parcial identifica o que está operacional e o que resta conferir.

O [registro individual dos 163 rituais](RITUAL_TRACEABILITY.md) discrimina as formas com rolagens de catálogo e os efeitos que ainda requerem curadoria. A busca de `paranormal-compendium.component` reaproveita o inventário autorizado, as origens disponíveis para treinamento e o catálogo da ficha. A integração é verificada pelos testes de navegador de progressão, inventário e rituais.

## Livro de Regras

| Regra | Fonte | Estado | Implementação | Validação |
| --- | --- | --- | --- | --- |
| Rolagem com atributo positivo | OP pp. 14 e 39 | Implementada | `D20Checks.cs` | `SheetRuleActionTests` |
| Atributo zero conserva o menor de dois dados | OP pp. 14 e 39 | Implementada | `D20Checks.cs` | `ParanormalThreatTests` |
| Teste circunstancial e atributo negativo | OP pp. 14 e 39, SH p. 81 | Parcialmente implementada | D20Checks e WeaponActions selecionam o atributo apenas para o teste. Com −2, conservam o menor de quatro dados. Penalidade adicional em dados com atributo negativo depende da mesa. | paranormal-guide-smoke.mjs |
| Início das três classes | OP pp. 14–15, 25, 29, 33 e 36 | Implementada para o cálculo básico | ParanormalCreation, ParanormalProgression e ParanormalIdentity usam a mesma classe para recursos, proficiências e treinamento. | ParanormalGuideProgressionTests e paranormal-guide-smoke.mjs |
| Defesa de proteção e escudo | OP p. 62 | Parcialmente implementada | ParanormalInventoryTotals seleciona a maior proteção equipada e um escudo. A mesa confere proficiência e outros bônus manuais. | paranormal-guide-smoke.mjs |
| Distribuição inicial de quatro pontos, teto 3 e troca de um atributo por 0 | OP pp. 14–15 | Implementada | `ParanormalAttributes.Assign` e painel de Progressão | `ParanormalGuideProgressionTests`, `paranormal-progression-smoke.mjs` |
| Saldo temporário acima do máximo | OP p. 36, Pontos Temporários | Implementada | `ParanormalTemporaryPoints` e `paranormal-resource.html` separam o saldo do máximo e do valor comum. | `VerifyTemporaryPoints`, `paranormal-scene-smoke.mjs` |
| Prioridade do gasto de pontos temporários | OP p. 36 | Implementada | `ParanormalTemporaryPoints` usa o saldo primeiro no ajuste pelo botão de subtração e no gasto confirmado de PE. | `VerifyTemporaryPoints` |
| Duração de pontos temporários | OP p. 36 | Parcialmente implementada | A cena expira o saldo comum de temporários. A mesa pode marcar outra duração. Fontes simultâneas com durações diferentes usam o mesmo saldo por recurso. | `VerifyTemporaryPoints` |
| Treinamento +5, +10, +15 e testes marcados como treinados | OP pp. 39–48 | Implementada | Escopo nas fichas com treinamento registrado. `ParanormalTraining` aplica o grau aos testes e preserva treinamento manual de fichas antigas | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Perícias iniciais de Combatente, Especialista e Ocultista | OP pp. 22, 25, 29 e 33 | Implementada | `ParanormalTraining` valida grupos fixos, escolhas da classe, substituições por duplicidade e Intelecto inicial | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Graduação de perícias em NEX 35% e 70% | OP pp. 26, 30 e 34 | Implementada | `ParanormalTraining` calcula saldos por classe e patamar, com +5 por graduação | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Perícias adicionais por aumento de Intelecto | OP p. 15 | Parcialmente implementada | Aumentos registrados no painel acrescentam uma perícia treinada e um espaço em cada graduação. Outras fontes seguem o ajuste manual. | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| PV e PE básicos das três classes | OP pp. 25, 29 e 33 | Implementada | `ParanormalProgression.cs` | `ParanormalGuideProgressionTests` |
| SAN básica das três classes | OP pp. 25, 29 e 33 | Implementada | `ParanormalProgression.cs` | `ParanormalGuideProgressionTests` |
| Limite de PE por turno e exceção de custo mínimo | OP p. 23 | Implementada | `ParanormalRules.cs` | `SheetRuleActionTests` |
| NEX padrão em passos de 5% e patamar final 99% | OP p. 23 | Implementada | `ParanormalProgression.cs` | `ParanormalGuideProgressionTests` |
| Concessão de perícias das 26 origens básicas | OP pp. 16–21, tabela 1.1 p. 19 | Implementada | `ParanormalOriginCatalogue` e `ParanormalTraining`; mestre escolhe as duas de Amnésico | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Habilidades das origens básicas | OP pp. 16–21 | Não implementada | Execução de poderes e efeitos específicos | — |
| Aumentos de atributo em NEX 20%, 50%, 80% e 95%, com teto 5 | OP pp. 26, 30, 34 | Implementada | `ParanormalAttributes.Increase`, com registro de cada marco | `ParanormalGuideProgressionTests`, `paranormal-progression-smoke.mjs` |
| Poderes e trilhas | OP pp. 24–35, tabelas 1.3–1.5 | Parcialmente implementada | ParanormalChoices vincula trilha, habilidades por marco e vagas de classe. Casca Grossa entra em PV e bloqueio. Faltam efeitos específicos e versatilidade. | paranormal-guide-smoke.mjs |
| Patentes, crédito e limites de categoria | OP pp. 51–53, tabela 3.1 | Parcialmente implementada | `ParanormalInventory` calcula a referência por patente. O inventário compara os itens requisitados presentes com a tabela. Prestígio e acumulação de requisições por missão seguem registro da mesa. | `ParanormalCoverageTests`, `paranormal-inventory-smoke.mjs` |
| Capacidade de carga, máximo e sobrecarga | OP p. 53 | Implementada | Escopo para itens com espaços definidos. `ParanormalInventory` agrega quantidades carregadas. `EfCharacterInventoryStore` valida o máximo sob bloqueio da ficha. Defesa, deslocamento e perícias afetadas usam a condição calculada. | `ParanormalCoverageTests`, `paranormal-inventory-smoke.mjs` |
| Proteções, equipamentos gerais e itens paranormais básicos | OP pp. 62–67, tabelas 3.6, 3.8 e 3.10 | Parcialmente implementada | `ParanormalEquipmentCatalogue` registra categoria e espaços. Mochila militar acrescenta 2 à carga quando carregada (p. 66). Equipar e aplicar demais efeitos ainda estão pendentes. | `ParanormalCoverageTests`, `paranormal-inventory-smoke.mjs` |
| Armas, munições, categorias, espaços e críticos | OP pp. 54–59, tabelas 3.3–3.4 | Parcialmente implementada | `ParanormalWeaponCatalogue` fornece 34 armas de inventário e seis munições. A ficha copia perícia, dano e crítico, incluindo arremesso listado, uso de duas mãos de Bastão e Espada e bônus de Força do Arco composto. Coronhada, ataques desarmados, armas improvisadas e efeitos especiais continuam no cadastro manual. | `ParanormalCoverageTests`, `paranormal-rules-smoke.mjs` |
| Arma Cruel, Perigosa e Mira Laser | OP pp. 60–61, tabela 3.5 | Implementada | Escopo para ataques do catálogo. O cadastro aplica +2 de dano fixo à arma Cruel e reduz em 2 o resultado natural necessário para ameaçar crítico com Perigosa ou Mira Laser. Valida os tipos de arma. | `ParanormalCoverageTests`, `paranormal-rules-smoke.mjs` |
| Calibre Grosso | OP pp. 60–61, tabela 3.5 | Parcialmente implementada | Acrescenta um dado ao dano base de armas compatíveis com balas ou cartuchos e informa a exigência de munição adequada à mesa. | `ParanormalCoverageTests`, `paranormal-rules-smoke.mjs` |
| Dum Dum e Explosiva | OP pp. 60–61, tabela 3.5 | Implementada | Escopo para ataques do catálogo. Balas curtas e longas recebem +1 no multiplicador ou +2d6 de dano extra, conforme as escolhas. O mestre e os jogadores confirmam o uso e a contagem de munição. | `ParanormalCoverageTests`, `paranormal-rules-smoke.mjs` |
| Categoria por modificação e espaço de arma Discreta | OP pp. 60–61, tabela 3.5 | Parcialmente implementada | Cada modificação selecionada aumenta a categoria em I no seu item. Discreta reduz o espaço em 1. O bônus contextual de Crime para ocultar a arma continua manual. | `ParanormalCoverageTests`, `paranormal-inventory-smoke.mjs` |
| Demais modificações de armas e Carregador Rápido | OP pp. 60–61 e SH p. 38 | Não implementada | Ataque, saque, alcance, camuflagem, rajadas, Furtividade e recarga em contexto. | — |
| Defesa e deslocamento por condições | OP pp. 82–89 e 310–312 | Parcialmente implementada | `D20Conditions.cs` e projeção Angular | `D20ConditionTests` |
| Ataque, dano e crítico | OP pp. 84–86 | Implementada | `WeaponActions.cs`, `ParanormalThreatRules.cs`, `DamageFormula.cs` | Smoke, `SheetRuleActionTests`, `ParanormalThreatTests` |
| Bloqueio, esquiva e contra-ataque | OP p. 88, Ações Especiais de Defesa | Parcialmente implementada | `ParanormalRules.cs` calcula a referência de RD e de bônus de Defesa e indica se há treino para contra-atacar. A ficha exibe os ajustes e a mesa confirma o uso e o limite por rodada. | `ParanormalCoverageTests` |
| Manobras e oposição | OP pp. 85–86 e 179 | Parcialmente implementada | Rolagem independente com tamanho; mesa registra a consequência. | `ParanormalThreatManeuverTests` |
| Interlúdio, dormir e relaxar | OP pp. 92–93 | Parcialmente implementada | `ParanormalRules.cs` calcula recuperação para ajuste manual | `SheetRuleActionTests` |
| Sanidade, afinidade e poderes paranormais | OP pp. 110–116 | Parcialmente implementada | ParanormalCreation e ParanormalChoices validam afinidade inicial, concessões gratuitas e requisitos cadastrados. Sangue de Ferro e Potencial Aprimorado entram nos máximos. Conexão e efeitos de afinidade pendentes. | paranormal-guide-smoke.mjs |
| Escolhido pelo Outro Lado, vagas por marco e novos círculos | OP pp. 32–33, tabela 1.5 | Implementada | `ParanormalRituals` registra as vagas e valida o círculo no marco de aquisição. | `ParanormalCoverageTests`, `paranormal-ritual-smoke.mjs` |
| Aprender Ritual e rituais concedidos por trilha | OP pp. 114 e 123 | Parcialmente implementada | `ParanormalRituals` valida Intelecto e NEX para Aprender Ritual, e trilha e marco para as concessões. A mesa confirma a fonte. Aquisição completa do poder, substituição de um ritual conhecido e Transcender seguem pendentes. | `ParanormalCoverageTests`, `paranormal-ritual-smoke.mjs` |
| Custo por círculo, aprimoramentos e DT de resistência | OP pp. 119–121 | Parcialmente implementada | `ParanormalRituals` calcula PE e DT, valida círculo e afinidade, consulta margem no turno e aceita custo final ajustado pela mesa. Aplicações específicas de catalisadores, componentes e poderes continuam pendentes. | `ParanormalCoverageTests`, `paranormal-ritual-smoke.mjs` |
| Custo do Paranormal e perda direta de SAN de Medo | OP p. 121 | Implementada | Escopo como rolagem e consulta. `ParanormalRituals` calcula Ocultismo DT 20 + PE, identifica a margem de falha e indica as perdas. Fornece a perda direta por forma de Medo. A mesa registra os recursos e decide a conjuração. | `ParanormalCoverageTests`, `paranormal-ritual-smoke.mjs` |
| Lista de rituais e versões | OP pp. 122–143 | Parcialmente implementada | `ritual-catalogue.json` identifica 85 opções individuais, incluindo os quatro elementos de Amaldiçoar Arma. Cicatrização (p. 126) e Decadência (p. 129) oferecem fórmulas por forma. As demais fórmulas e efeitos particulares continuam pendentes. | `ParanormalCoverageTests` |
| Itens amaldiçoados e componentes | OP pp. 118 e 144–151 | Parcialmente implementada | EstudosEquipment aplica aumento de categoria e oposição de elementos nas maldições de EO. Catálogo básico de maldições pendente. | paranormal-guide-smoke.mjs |
| Personagem NEX 0, idade variada, munição, lesões, inspiração e loucura não letal | OP pp. 171–175 | Parcialmente implementada | Configuração reconhece munição e inspiração; movimentação de munição pode ser registrada pelo mestre. | `ParanormalThreatTests` |
| Presença Perturbadora, imunidades e Enigma | OP pp. 178–181 | Parcialmente implementada | Dados, DT, NEX indicado e controles manuais. As defesas podem ser condicionadas ao Enigma. | Smoke, `ParanormalThreatTests` |
| Sentidos, camuflagem, vulnerabilidade, RD e fortificação | OP pp. 178–181 e clarificações v1.3 | Implementada | `ParanormalThreatPerception.cs`, `ParanormalThreatDefenses.cs` | `ParanormalThreatPerceptionTests`, `ParanormalThreatTests` |
| Ameaças da Realidade, criaturas e perigos de referência | OP pp. 182–293 | Parcialmente implementada | Ficha e biblioteca da mesa, com JSON. Bestiário da edição pendente. | Smoke de regras |

## Sobrevivendo ao Horror

| Regra | Fonte | Estado | Implementação | Validação |
| --- | --- | --- | --- | --- |
| Nível separado do NEX real | SH p. 98 | Implementada | `ParanormalProgression.cs`, regras da campanha e comandos de ficha | Smoke, `ParanormalGuideProgressionTests` |
| Graduação de perícias em níveis 7 e 14 com NEX e Experiência | SH p. 98 e OP pp. 26, 30 e 34 | Implementada | `ParanormalTraining` consulta o nível real | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Exposição branda, moderada, profunda e total | SH pp. 98–99 | Implementada | `ParanormalProgression.Exposure`, confirmação do mestre | `ParanormalGuideProgressionTests` |
| Exposição ao aprender ritual e teto natural | SH p. 99 | Implementada | `ParanormalRituals` registra o aprendizado e soma o círculo respeitando o teto da campanha com NEX e Experiência. Exposições externas continuam disponíveis ao mestre. | `ParanormalCoverageTests`, `paranormal-ritual-smoke.mjs` |
| Redução de exposição repetida a critério do mestre | SH p. 99 | Implementada | `ParanormalRules`, redução limitada ao grau selecionado | `paranormal-progression-smoke.mjs` |
| Alterações gerais em NEX 25% e 35% | SH p. 99 | Implementada | `ParanormalExposureRules`, bônus de Ocultismo treinado, penalidades escolhidas e referência de PE | `ParanormalGuideProgressionTests`, `paranormal-progression-smoke.mjs` |
| Afinidade e Transcender | SH pp. 98–103 | Parcialmente implementada | Elegibilidade em NEX 50%. Conexão, poderes e alterações elementais pendentes. | `ParanormalGuideProgressionTests` |
| Concessão de perícias das 19 origens do suplemento | SH pp. 8–13 | Implementada | `ParanormalOriginCatalogue` e `ParanormalTraining`; Profetizado escolhe a perícia ligada à premonição | `ParanormalCoverageTests` |
| Poderes de origem, trilhas, classe Sobrevivente e poderes gerais | SH pp. 7–36 | Parcialmente implementada | ParanormalChoices.Tables inclui trilhas das classes básicas e poderes. Sobrevivente e treinamento especial estão discriminados abaixo. Efeitos de origem permanecem parciais. | paranormal-guide-smoke.mjs |
| Categoria e espaços dos novos equipamentos gerais | SH p. 40, tabela 1.5 | Implementada | `ParanormalEquipmentCatalogue` preenche o inventário com o material permitido, incluindo espaços fracionários | `ParanormalCoverageTests`, `paranormal-inventory-smoke.mjs` |
| Rituais do suplemento | SH pp. 48–56 | Parcialmente implementada | `ritual-catalogue.json` identifica 16 opções e suas formas. Esfolar (p. 48) fornece os dados de dano nas três formas. Os demais efeitos específicos seguem pendentes. | `ParanormalCoverageTests` |
| Novas armas e munição de estilingue | SH pp. 37–38, tabela 1.4 | Parcialmente implementada | `ParanormalWeaponCatalogue` fornece 11 armas, registra o meio espaço da shuriken e inclui as bolinhas de estilingue. O estilingue inclui Força no dano. Efeitos particulares, contagem de cartuchos e disparo simultâneo continuam no controle da mesa. | `ParanormalCoverageTests` |
| Efeitos de equipamentos, poderes paranormais e itens amaldiçoados | SH pp. 37–61 | Não implementada | Efeitos de ficha e catálogos específicos | — |
| Perseguição a pé, com veículo ou montaria | SH pp. 90–91 | Implementada | `ParanormalPursuits` usa Atletismo, Pilotagem ou Adestramento e oferece as metas de 2/2, 3/3, 5/3 e 7/3. A mesa informa a DT ou usa oposição e confirma o resultado de cada rodada. | `ParanormalCoverageTests`, `paranormal-scene-smoke.mjs` |
| Cortar Caminho, Esforço Extra, Despistar e perícias alternativas | SH pp. 90–91 | Implementada | `ParanormalPursuits` separa teste e confirmação, limita a perícia alternativa e calcula a referência de Esforço Extra. | `VerifyPursuits`, `paranormal-scene-smoke.mjs` |
| Criar Obstáculo | SH p. 90 | Parcialmente implementada | `ParanormalPursuits` e `paranormal-scene-tools.component` separam teste de atributo DT 15, penalidade de um dado e redução de DT confirmada. A mesa controla o limite coletivo de uma criação por rodada. | `paranormal-scene-smoke.mjs` |
| Sacrifício | SH p. 91 | Implementada | Registro exclusivo de falha e opção de auxílio de um dado na ficha dos demais participantes. | `ParanormalPursuits`, `paranormal-scene-smoke.mjs` |
| Atrapalhar | SH p. 91 | Parcialmente implementada | Luta separada de Atletismo. A presa marca a penalidade na própria ficha. Igualdade de sucessos e situação da cena conferidas pela mesa. | `ParanormalPursuits`, `paranormal-scene-smoke.mjs` |
| Eventos de perseguição | SH p. 91 | Não implementada | Catálogo e referência de eventos | — |
| Investigações, medo, furtividade e fabricação | SH pp. 81–97 | Não implementada | Registros específicos, testes estendidos e progressão | — |
| Jogando sem Sanidade, Ferimentos Debilitantes e Jogando sem Mapa | SH pp. 104–107 | Parcialmente implementada | ParanormalProgression.BaseDetermination e ParanormalChoices permitem calcular e ajustar PD. Conversão dos demais gastos e outras variantes pendentes. | ParanormalGuideProgressionTests, paranormal-guide-smoke.mjs |
| Aprendizado lento | SH p. 113 | Implementada | `ParanormalRituals` oferece vagas nos marcos ímpares e preserva as três iniciais. | `ParanormalCoverageTests` |
| Aprendizado em campo | SH p. 113 | Parcialmente implementada | Calcula DTs 20/25/30/35, rola Ocultismo e oferece confirmação separada. O mestre confirma fonte e ação de interlúdio e controla consumo de selos. O número de registros compartilha o limite técnico do estado da ficha. | `ParanormalCoverageTests`, `paranormal-ritual-smoke.mjs` |
| Evolução por Patentes e Conjuração Complexa | SH pp. 108–117 | Não implementada | Progressão por patente, estágios, preparação e substituições de poderes. | — |
| Iniciativa sem rolagem no Combate Narrativo | SH p. 119 | Implementada | Escopo como cálculo. `ParanormalNarrativeCombat` soma +3 por d20 ao bônus. O mestre ordena participantes e medeia empates. | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Dano fixo, crítico ×2 e crítico ×3 no Combate Narrativo | SH p. 120 | Implementada | `ParanormalNarrativeCombat` usa médias baixas e altera somente os dados multiplicáveis. Comandos de personagem e ameaça preservam recursos. | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Conjuração de rituais desconhecidos | SH p. 117 | Parcialmente implementada | Exige opção da campanha, treinamento e confirmação da fonte e etapas. `ParanormalRituals` verifica Ocultismo DT 25 + PE. A mesa gerencia preparação, limites especiais e custos. | `ParanormalCoverageTests`, `paranormal-ritual-smoke.mjs` |
| Desastres paranormais | SH p. 118 | Implementada | Escopo como rolagem e consulta. d8 com oito resultados. Surto e Assalto rolam dano por círculo. Consumo indica VD de referência. A mesa decide condições, perdas, criaturas e demais consequências. | `ParanormalCoverageTests`, `paranormal-ritual-smoke.mjs` |
| Coreografias, distância narrativa e novas ameaças | SH pp. 119–121 e cap. 3 | Não implementada | Ferramentas adicionais e catálogo | — |

## Estudos do Outro Lado

| Regra | Seção | Estado | Implementação | Validação |
| --- | --- | --- | --- | --- |
| Arremesso conforme FOR | Usos Extras de Atributos | Implementada | `EstudosAttributeRules.cs` | `ParanormalGuideProgressionTests` |
| AGI em ataque à distância | Usos Extras de Atributos | Implementada | `WeaponActions.cs` para ataques de personagem baseados em Pontaria | Smoke de regras |
| Deslocamento adicional por AGI | Usos Extras de Atributos, PDF p. 7 | Implementada | `EstudosAttributeRules.cs` e projeção do deslocamento na ficha, antes das condições | `ParanormalGuideProgressionTests` |
| INT acrescentado à SAN básica | Usos Extras de Atributos | Implementada | `ParanormalProgression.cs` e ficha | `ParanormalGuideProgressionTests` |
| Limite de auxiliares, pessoas cobertas e rodadas de corrida | Usos Extras de Atributos | Implementada | Indicadores em `EstudosAttributeRules.cs` | `ParanormalGuideProgressionTests` |
| Defesa por Vigor 5 alcançado com aumentos | Atingindo 5 em um Atributo, PDF p. 7 | Implementada | `EstudosMastery` verifica a origem do aumento e projeta o bônus na Defesa efetiva | `ParanormalCoverageTests` |
| Perícia aprovada por Intelecto 5 alcançado com aumentos | Atingindo 5 em um Atributo, PDF p. 7 | Implementada | `EstudosMastery`; mestre confirma a escolha, exclui Luta e Pontaria e suspende bônus abaixo de 5 | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Empurrão de Força, movimento de Agilidade e aliados de Presença ao atingir 5 | Atingindo 5 em um Atributo, PDF p. 7 | Parcialmente implementada | `EstudosMastery` verifica a origem e calcula o alcance ou limite. A mesa controla ações, deslocamento e aliados. | `ParanormalCoverageTests` |
| Dado de dano de Força por passos | EO, Usos Extras de Atributos, PDF p. 6 | Parcialmente implementada | `EstudosDamageSteps`, `WeaponActions` e `ParanormalThreatRules` substituem a referência positiva `{forca}` de Luta ou ataque corpo a corpo, fora do crítico e dos passos da arma. Bônus já somados em números precisam de edição manual. | `VerifyStrengthAndDurability`, `paranormal-rules-smoke.mjs` |
| Agilidade no ataque à distância de ameaças | EO, Usos Extras de Atributos, PDF p. 6 | Implementada | `ParanormalThreatRules`, `NpcSheetEndpoints` e `EncounterThreatEndpoints` consultam a opção da campanha. | `VerifyStrengthAndDurability` |
| Relógios de 3, 4, 6, 8 ou 12 segmentos | Relógios narrativos | Implementada | `ParanormalClockEndpoints.cs` e escudo do mestre | Smoke, `ParanormalGuideProgressionTests` |
| Avanço, conclusão e regressão manual | Relógios narrativos | Implementada | `ParanormalClockRules.cs` | Smoke, `ParanormalGuideProgressionTests` |
| Relógio público, parcial e secreto | Relógios narrativos | Implementada | Projeção autorizada em `ParanormalClockEndpoints.cs` | Smoke de regras |
| Estivador, perícias e Distribuição de Peso | Origens, PDF p. 10 | Implementada | `ParanormalTraining` registra Atletismo e Profissão. `ParanormalInventory` aumenta a capacidade em 2 sem alterar Força. | `ParanormalCoverageTests` |
| [61 origens e habilidades](ESTUDOS_ORIGINS.md) | Origens, revisão online de 27/12 | Parcialmente implementada | `EstudosOrigins.cs` e `ParanormalTraining.cs` concedem as perícias. A ficha mostra os ajustes, oferece os testes indicados e registra limites manualmente. Consulte o detalhamento por origem. | `VerifyEstudosOrigins`, `paranormal-progression-smoke.mjs` |
| Amalgamado, criação de outra consciência | EO, Origens, revisão de 27/12 | Implementada | `EstudosConsciousness`, `ExecuteCharacterRule` e `paranormal-consciousness.component`. Mestre confirma nome, classe, atributos mentais e treino. O corpo, NEX, nível, patente e inventário são únicos. | `VerifyConsciousness`, `paranormal-progression-smoke.mjs` |
| Amalgamado, máximos compartilhados | EO, Duas Consciências | Parcialmente implementada | `EstudosConsciousness` calcula os mínimos básicos por recurso. Aplicação inicial explícita, recálculo em Progressão. Modificadores externos por consciência ainda exigem conferência. | `VerifyConsciousness` |
| Amalgamado, troca de controle | EO, Duas Consciências | Parcialmente implementada | `EstudosConsciousness` alterna treino, idiomas, rituais e dados mentais com gasto confirmado e limite de cena. Habilidades personalizadas, equivalência de usos e efeitos sustentados seguem manuais. | `VerifyConsciousness`, `paranormal-progression-smoke.mjs` |
| Progressão de Passos de Dano | Combate, Passos de Dano, revisão online de 27/12 | Parcialmente implementada | `EstudosDamageSteps.cs` e `WeaponActions.cs` ajustam o dano-base da arma por saldo declarado, incluindo piso, aproximação pela média e aplicação antes do crítico. Mantêm dados extras e bônus fixos separados. Rituais, ameaças e fontes automáticas de passos ainda precisam de integração. | `ParanormalCoverageTests` |
| Poderes gerais, Combatente, Especialista e Ocultista | EO, Criação de Personagem e Classes, PDF pp. 16–38 e Poderes pp. 142 ss. | Parcialmente implementada | ParanormalChoices.Tables registra as opções disponíveis na revisão online. Habilidades sem dados ficam sem concessão. | paranormal-guide-smoke.mjs |
| Venenos, substâncias, reagentes, implantes, próteses e modificações | EO, Equipamento e Implantes, PDF pp. 39–59 e 80–85 | Parcialmente implementada | EstudosCatalogue oferece consulta e marcadores. Aplicação, custos e compatibilidade parcial. | ParanormalGuideProgressionTests (catálogo) |
| Robótica, drones, vigilância, veículos, montaria e subaquático | EO, Equipamento e Regras, PDF pp. 39–59 e seções correspondentes na revisão online | Parcialmente implementada | EstudosEquipment e EstudosCatalogue incluem itens, módulos e saldos de PV. Faltam controles de pilotagem, montagem e combate. | paranormal-guide-smoke.mjs |
| Saldo, aumentos permanentes, idioma nativo gratuito e compra de proficiência | Idiomas, PDF pp. 60–61 | Implementada | `EstudosLanguages.cs` e painel de Progressão | `ParanormalGuideProgressionTests`, `paranormal-progression-smoke.mjs` |
| Teste de Intelecto por proficiência, DT, referência e família linguística | Idiomas, PDF pp. 61–64 | Implementada | `EstudosLanguages.cs`, parentesco confirmado pela mesa | `ParanormalGuideProgressionTests`, `paranormal-progression-smoke.mjs` |
| Estudar Idioma, sucessos cumulativos e bônus de instrução | Interlúdio, PDF p. 109 | Parcialmente implementada | Rolagem e confirmação separadas. Consumo da ação e materiais confirmados pela mesa. | `ParanormalGuideProgressionTests`, `paranormal-progression-smoke.mjs` |
| Medicina, ferimentos e psicologia | EO, Regras, PDF pp. 64–72 e 86–89 | Parcialmente implementada | EstudosCatalogue registra ferimentos, traumatismos, cirurgias, traumas e fobias. A mesa acompanha tratamentos. | ParanormalGuideProgressionTests (catálogo) |
| Toxicidade acumulada e limite | EO, Toxicologia, revisão de 27/12 | Implementada | `EstudosToxicology` e `paranormal-toxicology.component` usam Vigor permanente registrado, com o valor da ficha para agentes sem distribuição guiada. | `VerifyToxicology`, `paranormal-scene-smoke.mjs` |
| Intoxicação crítica | EO, Toxicologia | Implementada | `EstudosToxicology` apresenta o patamar e permite Fortitude DT 25, sem condição automática. | `paranormal-scene-smoke.mjs` |
| Eliminação por hora, Dormir e Processador de toxinas | EO, Toxicologia e Implantes | Parcialmente implementada | `EstudosToxicology` registra horas, eliminação convencional e processador confirmado. A mesa separa as exceções e ajusta o total. | `VerifyToxicology`, `paranormal-scene-smoke.mjs` |
| Identificação e categoria de venenos | EO, Venenos | Implementada | `EstudosToxicology` usa a perícia selecionada, a DT do veneno e a categoria de referência se ausente. | `VerifyToxicology`, `paranormal-scene-smoke.mjs` |
| Tolerância por substância | EO, Tolerância | Parcialmente implementada | `EstudosToxicology` contabiliza cenas distintas e interlúdios, projeta toxicidade e benefícios. Duração e valor do benefício instantâneo ainda são conferidos pela mesa. | `VerifyToxicology` |
| Dependência, abstinência e tratamento | EO, Dependência | Parcialmente implementada | `EstudosToxicology` registra por substância, associa perícia, DT, sintomas e sucessos. O mestre confirma frequência e requisitos adicionais. Catálogo individual pendente. | `VerifyToxicology`, `paranormal-scene-smoke.mjs` |
| Engenharia, complexidade, infraestrutura e etapas | Engenharia, PDF pp. 90–91 | Parcialmente implementada | `EstudosEngineering` fornece a tabela de DT, sucessos, componentes e espaços. As rolagens do planejamento, fabricação, validação e correção verificam treinamento, confirmação da etapa e infraestrutura. A mesa mantém o registro do projeto e dos materiais. | `ParanormalCoverageTests`, `paranormal-scene-smoke.mjs` |
| Defeitos de fabricação | Engenharia, PDF p. 91 | Implementada | Escopo como rolagem. Após três falhas informadas, uma rolagem separada consulta a tabela d8. O mestre registra o defeito e decide a reavaliação. | `ParanormalCoverageTests`, `paranormal-scene-smoke.mjs` |
| Invasão, Investigação e demais ações de Interlúdio | EO, Interlúdio, PDF pp. 109 ss. | Parcialmente implementada | EstudosCatalogue inclui 20 ações de interlúdio com controle manual. Invasão e investigação permanecem pendentes. | ParanormalGuideProgressionTests (catálogo) |
| Combate, confiança, vínculos e interação social | Regras | Não implementada | Mecânicas específicas e condições | — |
| Anomalias, mutações, enxertos, parasitas e simbiose | EO, O Outro Lado, PDF pp. 128–141 | Parcialmente implementada | EstudosCatalogue oferece registro de mutações, enxertos, parasitas e simbiontes. Faltam custos, anomalias e aplicação dos efeitos específicos. | ParanormalGuideProgressionTests (catálogo) |
| Rituais e formas avançadas | EO, Rituais, PDF pp. 147–162 e revisão de 27/12 | Parcialmente implementada | 62 opções. Há fórmulas de efeito em 26 entradas e rolagens secundárias em cinco. As invocações e os efeitos condicionais ainda exigem conferência. | `VerifyRituals`, `paranormal-ritual-smoke.mjs`, [matriz individual](RITUAL_TRACEABILITY.md) |
| Poderes e itens amaldiçoados | EO, Poderes e Itens Amaldiçoados, revisão online sem paginação estável | Parcialmente implementada | EstudosEquipment inclui itens e maldições, valida alvo mecânico e elementos. Efeitos e propriedades narrativas são manuais. | paranormal-guide-smoke.mjs |
| Cerimônias, pactos, Membrana e territórios | O Outro Lado | Não implementada | Estado, requisitos e dependências | — |
| Criaturas adaptativas, capacidade e aquisição entre cenas | Criaturas adaptativas, PDF pp. 176–177 | Parcialmente implementada | `ParanormalThreatDevelopment` valida capacidade 1–4, sobrevivência confirmada e adaptações simultâneas distintas. Resistência adquirida aplica RD 5 ao tipo informado. Mobilidade adaptativa acrescenta 3 m. As demais adaptações e testes de identificação ainda estão pendentes. | `ParanormalCoverageTests`, `paranormal-rules-smoke.mjs` |
| Ameaças progressivas, ecologia, investigação e consequências persistentes | O Mestre, PDF pp. 176–179 | Não implementada | Estágios de campanha, intervenções e vínculo aos relógios. | — |

### Controles de Estudos verificados em 30/12/2026

| Regra | Seção de EO na revisão de 27/12 e localização da cópia PDF | Implementação | Testes e limites |
| --- | --- | --- | --- |
| Carga corporal e sobrecarga | Implantes, Carga corporal e Sobrecarga, pp. 80–85 | EstudosCatalogue.Limits e StudyReference.OverloadDifficulty usam Vigor permanente e carga de implantes e enxertos. Próteses restaurativas têm carga zero. | paranormal-guide-smoke.mjs verifica a soma de implante e enxerto e a DT. A região anatômica e a integridade ficam a cargo da mesa. |
| Instabilidade | Mutações, pp. 128–130 | EstudosCatalogue.Limits soma os graus, compara com o limite de adaptação e indica DT de Fortitude até 40. O mestre registra a concessão. | paranormal-guide-smoke.mjs verifica dois graus 3, limite 5, DT 20 e acesso negado ao jogador. |
| Rejeição, infestação e conflito | Enxertos, Parasitas e Simbiose, pp. 131–141 | StudyReference.Limit limita contadores em 5, 4 e 3 respectivamente. StudyRecord computa o estado de rejeição. | paranormal-guide-smoke.mjs cobre rejeição 3 e recusa de 6. Remoção, intervalo, testes e efeitos dependem da mesa. |

## Guia de Criação de Ameaças

| Regra | Fonte | Estado | Implementação | Validação |
| --- | --- | --- | --- | --- |
| Âncoras de PV, Defesa, ataque, DT e DPR de VD 0–1000 | G pp. 2–4 | Implementada | `ParanormalThreatGuide.Tables.cs` | `ParanormalGuideProgressionTests` |
| Interpolação dentro das âncoras | G p. 2 | Implementada | `ParanormalThreatGuide.Recommend` | `ParanormalGuideProgressionTests` |
| Doze funções primárias | G p. 4 | Implementada | `ParanormalThreatGuide.cs` e assistente | `ParanormalGuideProgressionTests` |
| Atributos, máximos e três resistências | G pp. 4–5 | Implementada | Faixas exatas e comparação com atributos cadastrados | `ParanormalGuideProgressionTests` |
| RD, regeneração e mobilidade | G pp. 5–6 | Parcialmente implementada | `ParanormalThreatGuide` apresenta faixas e avisa sobre deslocamento discrepante. | `ParanormalGuideProgressionTests` |
| PV efetivos e duração | G pp. 5 e 9 | Implementada | `ParanormalThreatGuide.Durability` e `paranormal-threat-guide.component` estimam rodadas com dano bruto do grupo e comparam com cinco portes. | `VerifyStrengthAndDurability`, `paranormal-rules-smoke.mjs` |
| Presença por VD e NEX imune | G p. 6 | Implementada | Tabela e aplicação explícita pelo mestre | `ParanormalGuideProgressionTests` |
| Turnos de chefe, pontos e reações especiais por rodada | G p. 7 | Implementada | Escopo como contadores. `ParanormalBossEconomy` usa as faixas de VD e os custos de 1, 2 e 3 pontos. O mestre confirma turnos, gastos, reações e renovação na instância. | `ParanormalCoverageTests`, `paranormal-rules-smoke.mjs` |
| Repertório, passivas, ações, reações e fases | G p. 8 | Parcialmente implementada | `paranormal-threat-guide.component` separa ataques de reação. Fases com registro manual. Falta estruturar o repertório específico por fase. | `ParanormalGuideProgressionTests`, `paranormal-rules-smoke.mjs` |
| Habilidades de ameaça | G p. 8 | Implementada | `ParanormalThreatSheet`, `paranormal-threat-editor.component` e `paranormal-threat-sheet.component` registram alcance, alvo, resistência, duração, frequência e contramedida. O assistente lista lacunas sem bloquear. | `VerifyStrengthAndDurability`, `paranormal-rules-smoke.mjs` |
| Quatro faixas sugeridas de PV e transições de fase | G p. 10 | Implementada | Escopo como recomendação e registro. `ParanormalThreatDevelopment` compara os PV exatamente com os limiares de 75%, 50% e 25%. O mestre confirma a fase e registra a estratégia, o ambiente ou a fraqueza. | `ParanormalCoverageTests`, `paranormal-rules-smoke.mjs` |
| Probabilidade de acerto e iniciativa narrativa | G p. 8 | Implementada | `ParanormalThreatGuide.cs` e calculadora do assistente | `ParanormalGuideProgressionTests`, `paranormal-progression-smoke.mjs` |
| Custo de controle de leve a extremo | G pp. 8–9 | Implementada | `ParanormalThreatGuide.Control` calcula a reserva e o saldo. Área, duração e ausência de resistência pedem ajuste do mestre. | `ParanormalCoverageTests`, `paranormal-progression-smoke.mjs` |
| Identidade paranormal e integração com subsistemas | G p. 9 | Não implementada | Orientações específicas por ficha e por subsistema | — |
| PV e VD coletivos, integrantes e multiplicador | G p. 10 | Implementada | `ParanormalHorde` usa PV e VD individuais e quantidade inicial. Ataques e críticos usam a faixa dos integrantes capazes de atacar. O mestre controla essa participação e a cobertura de áreas. | `ParanormalCoverageTests`, `paranormal-rules-smoke.mjs` |
| Dados mentais adicionais da horda | G p. 10 | Implementada | `ParanormalThreatRules` soma os d6 pela faixa dos integrantes adicionais ativos à Presença da ameaça. | `ParanormalGuideProgressionTests`, `ParanormalCoverageTests` |
| Classificação e mecânica de enfrentamento | G pp. 10–11 | Implementada | Faixas no assistente | `ParanormalGuideProgressionTests` |
| Humanos, animais e máquinas | G p. 11 | Implementada | Ajustes, RD e supressão da Presença no assistente. As três categorias são aceitas por `ParanormalThreatSchema` e pelo editor. | `ParanormalGuideProgressionTests`, `paranormal-rules-smoke.mjs` |
| Orçamento de encontro por nível do grupo, dificuldade e fator de capacidade | G p. 2 | Implementada | `ParanormalThreatGuide.Encounter` e calculadora do assistente | `ParanormalGuideProgressionTests`, `paranormal-progression-smoke.mjs` |
| Revisão completa e protocolo de testes em mesa | G pp. 11–12 | Não implementada | Registro das observações e ajustes de VD | — |

## Complementos de criação e sessão de 30/12/2026

| Material e seção | Implementação | Evidência |
|---|---|---|
| OP 1.3, origens, tabela 1.1 e pp. 18–21. SH 1.3, NEX e Experiência, p. 98 | ParanormalOriginBenefits, referência e quatro benefícios passivos | ParanormalGuideProgressionTests, paranormal-guide-smoke |
| OP 1.3, Transcender, p. 114 e poderes pp. 115–116 | ParanormalChoices e ParanormalProgression, SAN por marco e concessão separada | ParanormalGuideProgressionTests e paranormal-guide-smoke |
| SH 1.3, Sobrevivente, pp. 30–32, tabela 1.2 e determinação p. 104 | ParanormalSurvivor, ParanormalTraining, ParanormalRituals e ParanormalProgression | ParanormalGuideProgressionTests, paranormal-guide-smoke |
| OP 1.3, regras opcionais, pp. 174–175. SH 1.3, Sobrevivência e Munição p. 38 | ParanormalOptionalRolls, ParanormalEquipmentCatalogue, WeaponActions, saldo manual | ParanormalGuideProgressionTests, paranormal-guide-smoke |

## Revisão de 31/12/2026

| Fonte e seção | Implementação e escopo | Verificação |
| --- | --- | --- |
| OP 1.3, classes pp. 25–34, SH 1.3, NEX e Experiência p. 98 | ParanormalProgression.UpdateMaxima compara referências antes e depois de cada comando de progressão coberto. O acompanhamento automático é uma política da criação guiada. Mantém saldos e máximos divergentes. | paranormal-guide-smoke e paranormal-edition-smoke |
| SH 1.3, Sobrevivente e treinamento especial, pp. 30–32, tabela 1.2 | ParanormalSurvivor.Train, ParanormalTraining.Special, ParanormalAttributes, ParanormalChoices e ParanormalRituals.RetainInitiated. Passagem a NEX 5%, com escolha do mestre, proficiências, perícias e preservação da trilha anterior. Parcial para combinações com regras opcionais. | paranormal-edition-smoke, paranormal-guide-smoke |
| OP 1.3, patentes e carga, pp. 52–53 | ParanormalInventory.ValidateChange e EfCharacterInventoryStore. Cotas por categoria de requisição. Permissão de excedentes configurada pela mesa. | ParanormalGuideProgressionTests.VerifyEquipmentPolicy, paranormal-inventory-smoke |
| OP 1.3, armas e modificações, pp. 54–61, tabelas 3.3 a 3.5. EO, revisão de 27/12, Atributos, Força | ParanormalWeaponCatalogue.CreateRow e WeaponActions. Perfil equipado na modalidade padrão. Crítico da Faca e modificação Cruel com dado de Força. Parcial para munição modificada e modos alternativos. | paranormal-edition-smoke e paranormal-rules-smoke |
| Guia 0.2 experimental, tabela de VD pp. 2–4 | ParanormalThreatGuide.Tables e ParanormalThreatSchema. Gravação de ameaças nos VD 0, 100, 500 e 1000 com PV e Defesa de referência. | ParanormalGuideProgressionTests e paranormal-rules-smoke |

Edição da base, aprovação, visibilidade, armazenamento de rascunhos e revisão otimista são políticas do Crônicas. O perfil Alpha & Ômega é uma configuração de campanha.

## Revisão de 01/01/2027

| Identificador | Fonte | Implementação e persistência | Evidência | Cobertura |
|---|---|---|---|---|
| OP-MOV-LIVRE | Livro de Regras 1.3, deslocamento, p. 89 impressa, PDF p. 99 | Criação livre de Ordem inicializa 9 m somente na ausência do campo. Mantém inclusive 0 explícito. | Suíte de regras e personal-workspace-browser.mjs | Parcial para legados sem proveniência |
| OP-LIMITES-FIXOS | Política do editor de fichas, sem nova regra do livro | Comando limits-pin e marcadores op_fixo_pv, op_fixo_pe e op_fixo_san nos campos da ficha. Uma personalização pode coincidir com o máximo calculado. | Testes de regras e prévia de progressão | Parcial para os demais derivados |

Materiais locais conferidos nesta revisão incluem Livro 1.3 (332 páginas de PDF), Sobrevivendo 1.3 (226), Estudos (185, data interna não confirmada) e Guia (12, tratado como experimental conforme THREAT_CREATION). Não há validação integral das tabelas ou de Arquivos Secretos. A escolha de módulos no perfil não altera o estado de cobertura das mecânicas individuais.
