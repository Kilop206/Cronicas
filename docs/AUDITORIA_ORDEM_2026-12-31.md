# Ordem Paranormal no Crônicas · revisão de 31/12/2026

Entrega parcial sobre ffd4ea5. Esta revisão complementa a [auditoria anterior](AUDITORIA_ORDEM_2026-12-30.md). As evidências funcionais foram produzidas com contas de teste em loopback, PostgreSQL descartável e Chromium. Os resultados não certificam todos os módulos, bancos de usuários, combinações de regras ou dispositivos.

## Diagnóstico e correções

- A escolha de um modelo podia criar cópias sucessivas. A definição gerenciada `ordem_paranormal@1.3/v8` é incorporada ao servidor e comparada com o modelo Angular em teste. A criação em paralelo reutilizou a mesma base por proprietário. A biblioteca sinaliza equivalência estrutural e duplicatas exatas, preservando edições e personalizações. A API bloqueia edição direta, restauração e exclusão da base. Publicar uma cópia não transfere o marcador.
- O cadastro genérico partia de 10/10 e podia manter deslocamento zero e classe mecânica em branco. A correção inicial da identidade e dos cálculos guiados foi preservada. O teste de Ocultista NEX 65%, VIG 2 e PRE 2 retornou 62 PV, 78 PE, 80 SAN e 9 m na configuração básica. Não foi consultada a ficha específica da auditoria pública. Uma origem em dados de teste não pôde ser estabelecida.
- A criação pessoal dependia de regras disponíveis apenas em campanha. O assistente permite escolher suplementos, regras, patente e nível fora da campanha. A ficha retém o perfil pessoal. O servidor rejeita sobreposição das regras da campanha pelo rascunho.
- A prévia de progressão podia divergir da escrita. As novas fichas guiadas acompanham os máximos calculados nos comandos cobertos, preservando valores manuais divergentes e saldos. A prévia mostra a referência e os máximos efetivos a salvar. A transição de Sobrevivente a NEX 5% preserva estágio anterior, trilha, treinamento e o ritual de Iniciado no caso testado.
- O inventário só conferia aumentos de espaços. Agora a política opcional compara também requisições guardadas, quantidades e mudanças de categoria. Outra opção permite ao mestre registrar sobrecarga. Duas inclusões simultâneas para a última vaga de categoria IV produziram uma inclusão e uma rejeição.
- A arma copiada na criação envelhecia após alterações. No novo fluxo guiado, o vínculo padrão usa o identificador e a revisão do item equipado. Ataque, dano e crítico são separados e deixam recursos e munição intactos. A mesa continua responsável pelas consequências. Preservadas as linhas editáveis.
- A aprovação de uma publicação não alimentava a consulta na ficha. O compêndio oferece a fonte Homebrew, créditos, versão, filtros e cópia particular quando autorizada. A consulta pagina cinco publicações por vez, verifica associação à campanha e omite publicações retiradas ou privadas. A atualização de uma publicação não moveu a aprovação.

## Arquitetura, dados e compatibilidade

Foram mantidos Angular, ASP.NET Core e PostgreSQL. O domínio concentra a evolução, perfis, cotas e armas. Os casos de uso validam acesso e revisão. A infraestrutura materializa a edição sob bloqueio transacional e compara versões do inventário. Os adaptadores expõem a edição, opções, prévia e publicações aprovadas. Novos campos opcionais usam os documentos JSON e o estado de regras já existentes. Não houve DDL novo, remoção de histórico, alteração em massa ou migração automática de fichas. A suíte relacional aplicou e reverteu a cadeia de migrações em ambiente descartável.

A base gerenciada é instanciada sob demanda por conta para preservar chaves e permissões. As escolhas de publicação não instalam efeitos. A execução não incluiu mapas, movimentação de tokens ou VTT. Os fluxos existentes de sala, diário, convites, controles de acesso, retratos, versões, OBS e outros renderizadores foram mantidos. A cobertura individual varia conforme os testes abaixo.

## Verificação dos 22 cenários

Os nomes abreviados indicam scripts em `scripts/<nome>-smoke.mjs`. Cada resultado descreve o recorte exercitado.

| Nº | Evidência | Resultado observado |
| --- | --- | --- |
| 1–3 | paranormal-guide | Combatente 22/4/12, Especialista 18/5/16 em NEX 5%, Ocultista 62/78/80 em NEX 65%. Ordem PV/PE/SAN. Leitura após criação e classe sincronizada. |
| 4 | paranormal-edition, paranormal-guide | Sobrevivente 10/4/8. Treinamento para Combatente 18/4/8, Especialista 14/5/12, Ocultista 10/6/16. Evolução de Esotérico, ritual preservado, estágios e PD testados separadamente. |
| 5 | paranormal-guide | Alpha & Ômega, nível 14, NEX 65%, Oficial de Operações, duas concessões, regras opcionais e limite de criação. PV/PE/SAN 66/84/87 no caso testado. |
| 6–7 | paranormal-guide, paranormal-edition, paranormal-progression | NEX 5→10, nível 14→15 com NEX independente e PE máximo 90. Prévia sem gravação, edição manual de PV preservada. |
| 8 | paranormal-guide | Paramédico, Cirurgião, poder de Estudos, implante, enxerto, mutações e controle manual de rejeição. |
| 9–10 | paranormal-inventory, paranormal-guide, paranormal-edition | Alterações, maldição, carga, escudo e proteção com bônus total 7, cotas e conflitos. A versão anterior da arma foi recusada após a alteração. |
| 11 | paranormal-rules, paranormal-ritual, paranormal-guide, paranormal-edition | Testes de atributo e perícia, troca de atributo, dados negativos, crítico da Faca, modificador Cruel com Força de Estudos e rolagens de ritual. |
| 12 | paranormal-rules e ParanormalGuideProgressionTests | Percorridos os 1.001 VD. NPCs privados salvos nos VD 0, 100, 500 e 1000. PV/Defesa 5/10, 220/27, 1900/60 e 7000/70. Acesso de jogador negado. |
| 13–14 | paranormal-rules, paranormal-guide | Duas instâncias independentes, alterações manuais, escudo com ficha aberta, atualização ao vivo e revisão de turno concorrente. |
| 15–16 | community-privacy, character-lifecycle, character-companions | Permissões, notas privadas, isolamento de favoritos, restauração, conflitos e rotação de OBS. |
| 17 | paranormal-guide, character-systems | Exportação, reimportação JSON e geração de PDF com verificação de conteúdo na visualização de impressão. Sem certificação de cada página e módulo. |
| 18 | character-migrations, system-sheet-updates | Prévia, preservação de campos e referências, autorização, reversão, edição concorrente e cópias. |
| 19 | character-writes, sheet-events, paranormal-guide | Conflitos de versão, acesso revogado, notificações, sincronização e leitura após edição. |
| 20 | paranormal-guide, paranormal-edition, paranormal-content | Chromium com larguras de 390, 768 e 1440 px. No celular, rascunho pessoal, crítico, evolução e cópia de versão aprovada. Dispositivos físicos não testados. |
| 21 | test:plugins, fm e suítes .NET | Cinco modelos e fórmulas representativas, Feiticeiros & Maldições via HTTP/PostgreSQL. Sem campanha completa em cada sistema. |
| 22 | paranormal-rules, paranormal-edition, paranormal-ritual | Comparação antes/depois das rolagens e isolamento das instâncias. Nenhum efeito automático observado nas ações de Ordem testadas. |

### Execução

Passaram as compilações .NET e Angular, lint, 12 testes de arquitetura JS, 17 de qualidade, proxy e rotas, verificação de cinco modelos e rastreabilidade de 163 rituais. Passaram Chronicles.Rules.Tests, Chronicles.Architecture.Tests e Chronicles.Persistence.Tests. Além dos scripts da tabela, foram executados character-assets, character-systems, personal-workspace, campaign-associations, room, paranormal-scene e paranormal-content. A bateria foi distribuída por várias execuções locais. O limite de cadastros gerou HTTP 429 em um lote. Uma espera pelo salvamento de Vida expirou na primeira passagem. A repetição de paranormal-scene passou. A conferência dos dados foi ajustada para comparar leituras com a precisão temporal do PostgreSQL e considerar o dado de Força de Estudos.

## Cobertura pendente

- **P0**. Falta auditar integralmente cada capítulo, ampliar pré-requisitos, todas as exceções de origem, afinidade, versatilidade, treinamento e Transcender, completar as combinações de PD e experiência com treinamento especial e a fila de aprovações. O perfil pessoal oferece um subconjunto das opções de campanha. Rascunhos ficam no navegador. A comparação de máximos depende do valor anterior e não distingue personalização de valor igual. A migração assistida não reconstrói decisões antigas.
- **P1**. Faltam efeitos e formas de rituais, integração de todas as maldições, modos alternativos e munição no vínculo de arma. Permanecem parciais os módulos médicos, anatômicos, técnicos, ambientais e de combate de Estudos descritos no relatório anterior. A biblioteca de ameaças, todas as variações do Guia, os painéis do escudo, referências bidirecionais, visibilidade por registro e reconexões não receberam validação integral.
- **P2**. Falta aplicar precedência configurável por regra, integrar conteúdo comunitário a todos os seletores, transportar cada módulo entre fichas e conferir todos os PDFs. Faltam testes de tecnologias assistivas, dispositivos e redes reais e revisão independente de segurança. Não há evidência de paridade integral com o C.R.I.S.

Consulte [a matriz de fontes](RULES_TRACEABILITY.md), [o motor](RULES_ENGINE.md) e [os comandos](TESTING.md). O estado de publicação é conferido separadamente dos testes locais.
