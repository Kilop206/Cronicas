# Origens de Estudos do Outro Lado

Referência comum às linhas desta tabela [Estudos do Outro Lado](https://docs.google.com/document/d/1qayPbnAQlhpE_qmTHqCq6KHw9Q-wJXtivVdDC_LnS0M/edit), revisão de 27/12/2026, seção Origens. Cada título na primeira coluna identifica a subseção. A edição online não tem paginação estável.

O treinamento inicial concede as duas perícias em cada linha e compensa sobreposições de classe com escolhas livres. Os nomes das perícias abaixo são as chaves do modelo sem o prefixo `per_`. Profissão aceita as especializações do modelo. Para as origens com nome repetido no Livro de Regras ou em Sobrevivendo ao Horror, a campanha distingue os identificadores de Estudos.

Todas as linhas usam `EstudosOrigins.cs`, `ParanormalOriginTraining.cs`, `ParanormalTraining.cs`, `ParanormalRules.cs`, `paranormal-progression.component.ts` e `paranormal-sheet.component.html`. O teste `ParanormalCoverageTests.VerifyEstudosOrigins` percorre as 61 origens, confere a concessão e o registro de uso. O teste `paranormal-progression-smoke.mjs` verifica a seleção de Paramédico e o teste de Medicina na ficha. O bônus de carga de Estivador usa `ParanormalInventory.cs` e `VerifyInventory`.

A coluna de suporte descreve a habilidade além do treinamento. A mesa confirma o contexto, o custo, os gatilhos, a renovação dos usos, as escolhas específicas da criação e as consequências. Bônus sem perícia determinada ficam disponíveis como referência para o ajuste do teste. A rolagem não marca uso, não consome PE e não aplica condições. Em Amalgamado, o mestre cria um perfil vinculado e a troca confirmada alterna os dados pessoais sem duplicar inventário, condições ou recursos. A mesa controla usos equivalentes e efeitos sustentados.

| Origem e identificador | Perícias | Habilidade | Suporte além das perícias | Estado da origem |
|---|---|---|---|---|
| Adotado por Cultistas (`adotado-por-cultistas`) | ocultismo, intuicao | Costumes Proibidos | controle de uso por cena | Parcialmente implementada |
| Agente Funerário (`agente-funerario`) | medicina, religiao | Últimos Vestígios | controle de uso por cadáver, teste de medicina +5 | Parcialmente implementada |
| Agrimensor (`agrimensor`) | ciencias, sobrevivencia | Levantamento de Campo | consulta situacional | Parcialmente implementada |
| Amalgamado (`amalgamado`) | intuicao, vontade | Duas Consciências | vínculo, treino, atributos mentais, troca por cena e máximos básicos compartilhados | Parcialmente implementada |
| Amnésico (`estudos-amnesico`) | vontade, investigacao | Fragmentos | controle de uso por missão | Parcialmente implementada |
| Antigo Cobaia (`antigo-cobaia`) | fortitude, ciencias | Resposta Adquirida | controle de uso por cena, teste de fortitude | Parcialmente implementada |
| Apicultor (`apicultor`) | profissao, sobrevivencia | Colônia Inquieta | teste de sobrevivencia +5 | Parcialmente implementada |
| Apostador (`apostador`) | enganacao, intuicao | Dobrar a Aposta | controle de uso por cena | Parcialmente implementada |
| Arquivista (`arquivista`) | atualidades, investigacao | Referência Cruzada | controle de uso por cena, teste de investigacao +5 | Parcialmente implementada |
| Artista de Rua (`artista-de-rua`) | artes, acrobacia | Olhem para Mim | controle de uso por cena, teste de artes | Parcialmente implementada |
| Astrônomo (`astronomo`) | ciencias, sobrevivencia | Orientação Celeste | consulta situacional | Parcialmente implementada |
| Bombeiro (`bombeiro`) | atletismo, fortitude | Retirada de Emergência | controle de uso por rodada | Parcialmente implementada |
| Cartógrafo (`cartografo`) | investigacao, sobrevivencia | Mapa de Memória | consulta situacional | Parcialmente implementada |
| Cicatrizado pelo Outro Lado (`cicatrizado-pelo-outro-lado`) | fortitude, ocultismo | Marca Residual | controle de uso por cena | Parcialmente implementada |
| Chaveiro (`chaveiro`) | crime, profissao | Segredo Mecânico | controle de uso por cena, teste de crime +5 | Parcialmente implementada |
| Controlador de Tráfego (`controlador-de-trafego`) | percepcao, tatica | Janela Segura | controle de uso por perseguição | Parcialmente implementada |
| Cuidador (`cuidador`) | medicina, intuicao | Rotina de Cuidado | consulta situacional | Parcialmente implementada |
| Desertor (`desertor`) | tatica, furtividade | Quebra de Protocolo | controle de uso por cena, teste de furtividade ou enganacao +5 | Parcialmente implementada |
| Dublê (`duble`) | acrobacia, reflexos | Queda Ensaiada | controle de uso por cena, rolagem de `1d6+{agilidade}` | Parcialmente implementada |
| Eletricista (`eletricista`) | profissao, tecnologia | Isolamento | consulta situacional | Parcialmente implementada |
| Eco Temporal (`eco-temporal`) | intuicao, reflexos | Déjà-vu | controle de uso por cena, teste de reflexos | Parcialmente implementada |
| Endividado (`endividado`) | diplomacia, enganacao | Prazo Extra | controle de uso por cena, teste de diplomacia | Parcialmente implementada |
| Entomólogo (`entomologo`) | ciencias, medicina | Relógio Biológico | teste de ciencias +5 | Parcialmente implementada |
| Espeleólogo (`espeleologo`) | atletismo, sobrevivencia | Passagem Estreita | controle de uso por cena | Parcialmente implementada |
| Estivador (`estivador`) | atletismo, profissao | Distribuição de Peso | carga +2 | Implementada |
| Exilado (`exilado`) | sobrevivencia, vontade | Recomeço | controle de uso por missão, teste de diplomacia ou sobrevivencia +5 | Parcialmente implementada |
| Fã Obsessivo (`fa-obsessivo`) | atualidades, investigacao | Arquivo Pessoal | controle de uso por cena, teste de atualidades ou investigacao +5 | Parcialmente implementada |
| Falso Médium (`falso-medium`) | enganacao, ocultismo | Truque Conhecido | controle de uso por cena, teste de investigacao +5 | Parcialmente implementada |
| Fonoaudiólogo (`fonoaudiologo`) | medicina, intuicao | Leitura da Voz | controle de uso por cena, teste de intuicao +5 | Parcialmente implementada |
| Fugitivo da Justiça (`fugitivo-da-justica`) | furtividade, crime | Saída Alternativa | controle de uso por perseguição a pé | Parcialmente implementada |
| Guarda-Parque (`guarda-parque`) | sobrevivencia, percepcao | Trilha Interrompida | controle de uso por cena, teste de sobrevivencia +5 | Parcialmente implementada |
| Herdeiro de uma Relíquia (`herdeiro-de-uma-reliquia`) | ocultismo, atualidades | História de Família | controle de uso por missão | Parcialmente implementada |
| Inquilino de Lugar Assombrado (`inquilino-de-lugar-assombrado`) | percepcao, vontade | Ruídos Familiares | controle de uso por cena, teste de vontade +5 | Parcialmente implementada |
| Intérprete (`interprete`) | diplomacia, atualidades | Mediação Linguística | consulta situacional | Parcialmente implementada |
| Legista (`legista`) | medicina, investigacao | Padrão de Lesão | controle de uso por cena, teste de medicina +5 | Parcialmente implementada |
| Líder Comunitário (`lider-comunitario`) | diplomacia, intuicao | Esforço Coletivo | controle de uso por cena | Parcialmente implementada |
| Mensageiro Clandestino (`mensageiro-clandestino`) | crime, enganacao | Mensagem Disfarçada | teste de enganacao | Parcialmente implementada |
| Mergulhador (`estudos-mergulhador`) | atletismo, fortitude | Controle Respiratório | consulta situacional | Parcialmente implementada |
| Meteorologista (`meteorologista`) | ciencias, atualidades | Frente de Risco | teste de ciencias +5 | Parcialmente implementada |
| Museólogo (`museologo`) | artes, investigacao | Proveniência | controle de uso por cena, teste de artes ou investigacao +5 | Parcialmente implementada |
| Nascido em Isolamento (`nascido-em-isolamento`) | sobrevivencia, fortitude | Recursos Escassos | controle de uso por missão, teste de sobrevivencia | Parcialmente implementada |
| Nascido na Membrana (`nascido-na-membrana`) | ocultismo, percepcao | Sensibilidade | controle de uso por cena | Parcialmente implementada |
| Operador de Rádio (`operador-de-radio`) | tecnologia, percepcao | Sinal Fraco | controle de uso por cena, teste de tecnologia | Parcialmente implementada |
| Órfão de Desastre (`orfao-de-desastre`) | vontade, medicina | Ainda Há Tempo | controle de uso por cena | Parcialmente implementada |
| Paciente de Longa Permanência (`paciente-de-longa-permanencia`) | medicina, vontade | Recuperação Disciplinada | controle de uso por interlúdio, rolagem de `1d6` | Parcialmente implementada |
| Paramédico (`paramedico`) | medicina, reflexos | Triagem Rápida | controle de uso por cena, teste de medicina +5 | Parcialmente implementada |
| Perito Contábil (`perito-contabil`) | investigacao, atualidades | Rastro Financeiro | controle de uso por cena, teste de investigacao +5 | Parcialmente implementada |
| Portador de um Segredo (`portador-de-um-segredo`) | enganacao, vontade | Sangue Frio | controle de uso por cena, teste de enganacao +5 | Parcialmente implementada |
| Portador de um Vestígio (`portador-de-um-vestigio`) | investigacao, intuicao | Memória Alheia | controle de uso por missão | Parcialmente implementada |
| Refugiado (`refugiado`) | sobrevivencia, diplomacia | Bagagem Essencial | controle de uso por missão | Parcialmente implementada |
| Restaurador (`restaurador`) | artes, profissao | Preservar Evidência | controle de uso por cena | Parcialmente implementada |
| Retornado (`retornado`) | ocultismo, vontade | Lacuna Familiar | controle de uso por missão, teste de vontade | Parcialmente implementada |
| Rival de Família (`rival-de-familia`) | intuicao, diplomacia | Conheço Esse Jogo | controle de uso por cena, teste de intuicao +5 | Parcialmente implementada |
| Sem Identidade (`sem-identidade`) | crime, enganacao | Nome Emprestado | controle de uso por missão, teste de enganacao +2 | Parcialmente implementada |
| Socorrista de Montanha (`socorrista-de-montanha`) | atletismo, medicina | Ancoragem | consulta situacional | Parcialmente implementada |
| Técnico de Laboratório (`tecnico-de-laboratorio`) | ciencias, profissao | Amostra de Controle | controle de uso por cena, teste de ciencias | Parcialmente implementada |
| Testemunha Protegida (`testemunha-protegida`) | percepcao, furtividade | Rotina Comprometida | controle de uso por cena, teste de percepcao +5 | Parcialmente implementada |
| Viajante Itinerante (`viajante-itinerante`) | atualidades, diplomacia | Conhecimento de Passagem | controle de uso por missão, teste de atualidades ou diplomacia +5 | Parcialmente implementada |
| Vidreiro (`vidreiro`) | artes, profissao | Fratura Reveladora | controle de uso por cena, teste de investigacao +5 | Parcialmente implementada |
| Vigilante Noturno (`vigilante-noturno`) | percepcao, vontade | Ronda Habitual | teste de percepcao +2 | Parcialmente implementada |
| Vinculado (`vinculado`) | ocultismo, vontade | Âncora | controle de uso por cena, teste de vontade +5 | Parcialmente implementada |
