# Regras por campanha

Em **Sistema de fichas**, associe Ordem Paranormal 1.3 e abra a configuração de regras. Mestres habilitam opções e salvam a revisão da campanha. Jogadores consultam a configuração publicada. Em caso de edição concorrente, a API devolve conflito e conserva a configuração mais recente.

A configuração registra nível e NEX iniciais e máximos, limite de NEX na criação, patente, poderes adicionais, materiais, origens, trilhas, aprovações e regras personalizadas. As opções independentes são gravadas mesmo quando ainda aguardam implementação. O comportamento executável por opção está na [matriz](RULES_TRACEABILITY.md).

**Passos de Dano** pode ser ativado individualmente ou por **Todos os módulos de Estudos do Outro Lado**. A opção libera o saldo circunstancial nas rolagens de dano e crítico de armas da ficha de personagem.

Para oferecer origens com concessões de perícias, use os identificadores de material `ordem-1.3` e `sobrevivendo-1.3`. Os filtros usam identificadores como `academico`, `cultista-arrependido` e `reporter-investigativo`. A lista de aprovações pode conter o identificador da origem ou do material. Amnésico requer que o mestre confirme as perícias em campanha.

Para oferecer as [61 origens de Estudos](ESTUDOS_ORIGINS.md), habilite **Origens** ou **Todos os módulos de Estudos** e permita `estudos-outro-lado`. O mestre confirma o treinamento de Amalgamado. Use `estudos-amnesico` e `estudos-mergulhador` para distinguir as versões do suplemento. Os identificadores `amnesico` e `mergulhador` continuam associados às edições oficiais. A patente inicial fornece a referência de inventário até o mestre registrar outra patente na ficha.

**Combate Narrativo** disponibiliza o cálculo de iniciativa e dano fixo para as cenas em que a mesa escolher essa regra.

Para os rituais, permita `ordem-1.3` e `sobrevivendo-1.3` conforme a mesa. Para o catálogo de Estudos, permita `estudos-outro-lado` e habilite **Rituais** de Estudos ou **Todos os módulos de Estudos do Outro Lado**. A lista de aprovações aceita um identificador de ritual ou do material. Aprendizados já registrados continuam disponíveis caso a campanha restrinja um material depois.

**Aprendizado lento** e **Aprendizado em campo** são alternativas entre si. O primeiro libera vagas nos marcos ímpares. O segundo conserva as três vagas iniciais e oferece rolagens de estudo por círculo com confirmação do mestre. **Conjurando Rituais Desconhecidos** pode ser habilitado em separado.

Os catálogos de armas e munições usam os materiais permitidos. Para cadastrar um ataque por referência, a lista de aprovações pode conter o identificador da arma ou do material. **Guia de Criação de Ameaças** habilita a ficha de fases no encontro. **Criaturas adaptativas** habilita adaptações para instâncias de criaturas com capacidade definida e também é incluída em **Todos os módulos de Estudos do Outro Lado**.

As modificações guiadas de armas e munições exigem o Livro de Regras nos materiais. Para o cadastro de um ataque, inclua o identificador da modificação, como `explosiva` ou `mira-laser`, na lista de aprovações se a escolha precisar da confirmação do mestre.

Ative **Perseguições** para mostrar o registro em **Combate**. A mesa indica papel, transporte, meta e DT ou oposição. Ative **Engenharia** de Estudos para consultar projetos por complexidade na mesma área e rolar etapas com a infraestrutura e os contadores informados. **Todos os módulos de Estudos** inclui Engenharia.

**Preencher Alpha & Ômega** prepara o nível 14, NEX de criação até 65%, Oficial de operações, duas vagas paranormais gratuitas, Transcender separado, NEX e Experiência, Combate Narrativo, Contagem de Munição, Inspiração Resoluta, Rituais Desconhecidos e todos os módulos de Estudos. Confira os valores, materiais e restrições antes de salvar. O preenchimento mantém outras opções já marcadas. Algumas opções só registram a preferência da mesa. A aprovação de Arquivos Secretos e a execução integral dos módulos permanecem pendentes.

A criação livre começa habilitada. As listas de classes e equipamentos restringem o assistente por identificador. A API também verifica o material e a aprovação de novas referências, modificações e maldições no inventário. Campos personalizados e descrições livres continuam sujeitos à revisão da mesa. **Atributos negativos** também fica disponível ao permitir Sobrevivendo ao Horror. A opção **Determinação** habilita o saldo de PD.

Ative **Toxicologia** de Estudos para registrar substâncias e acompanhar tolerância e dependência. O contador de doses muda com o registro explícito de uso e o encerramento de cena. Os testes de intoxicação, identificação e tratamento registram rolagens. O participante registra os resultados e as consequências.

O painel busca permissões e aprovações em páginas de 20 registros. A lista approvedReleases referencia versões públicas de conteúdo de Ordem 1.3 pelo ID. O mestre pode remover ou substituir a referência explicitamente. A distribuição é de consulta. As decisões de precedência ficam no texto do mestre.

## Perfis de progressão

O mestre pode salvar, copiar, comparar, exportar e importar perfis nomeados neste navegador. O perfil de Alpha & Ômega inclui nível inicial 14, máximo 20, NEX de criação até 65%, Oficial de Operações, dois poderes, Combate Narrativo e o Guia. Preencher e revisar não publica uma alteração. A gravação da campanha exige a revisão vigente na API. Não há correção automática por nome da campanha. Nível 1 e opções desligadas podem corresponder ao padrão sem aplicação do perfil. Apenas o histórico da campanha real permitiria atribuir a causa.
