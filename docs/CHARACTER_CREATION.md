# Criação de personagens de Ordem Paranormal

## Assistente de Ordem 1.3

Escolha um modelo compatível e abra **Criação guiada de Ordem**. A campanha determina os materiais, o nível inicial, o teto de criação, a patente e a disponibilidade do formulário livre. O assistente reúne identidade e classe, atributos, origem, treinamento, trilha, poderes, rituais, equipamento, afinidade e revisão. Pesquise pelo nome e filtre por fonte. É possível voltar sem perder as escolhas. O navegador guarda o rascunho por conta, sistema e campanha. Em dispositivos compartilhados, descarte o rascunho ao sair.

Em **Paranormal**, use a busca para incluir os registros de Estudos permitidos pela campanha. O limite de carga corporal e o limite de adaptação consideram o Vigor permanente. Durante a sessão, registre a rejeição de cada enxerto, o estágio de infestação de cada parasita e o conflito do simbionte. Confirme o resultado de qualquer teste antes de alterar um marcador.

A prévia usa a mesma validação da gravação. Informe o nome, distribua os atributos e complete as perícias de origem e classe. Ao escolher uma trilha, confira a classe e o nível. É possível deixar vagas para a sessão. Confira os máximos calculados e a carga na revisão. A ficha nasce com os recursos cheios, as proficiências da classe, deslocamento básico de 9 m, os itens selecionados e uma linha de ataque por arma distinta compatível. A edição futura da arma e da linha é independente.

## Fichas existentes e criação livre

Em **Progressão → Treinamento de perícias**, pesquise pelo nome da origem ou da habilidade. A lista respeita os módulos, materiais e restrições da campanha. Para as [origens de Estudos](ESTUDOS_ORIGINS.md), confira as perícias e as condições antes do registro. Em **Habilidades**, abra a linha da origem para rolar os testes disponíveis. Marque o uso e ajuste os PE separadamente. Quando a mesa confirmar a renovação, use **Liberar novo uso**.

Para preparar a sessão, fixe ataques em **Combate**, rituais conhecidos em **Rituais** e poderes na linha expandida de **Habilidades**. A aba **Geral** também permite destacar campos numéricos. Os atalhos usam os dados atuais da ficha e os ajustes selecionados na aba correspondente. As preferências ficam neste navegador, separadas por conta e ficha.

Para criar um personagem sem campanha, abra **Minhas fichas**, escolha uma edição do Crônicas, uma publicação da comunidade ou um projeto seu. A ficha usa a referência da versão selecionada. **Ficha livre** continua disponível. A criação de uma variante independente é opcional e explícita.

Para criação em campanha, associe Ordem Paranormal 1.3 e configure as regras em **Sistema de fichas**. Abra a ficha especializada para editar identidade, atributos, perícias, recursos, inventário, habilidades e rituais. O modelo em uso determina quais campos estão disponíveis e quais têm fórmulas.

Na ficha de Ordem, o menu **Ficha** reúne a edição de informações, o retrato, as configurações de privacidade, a cópia do link, a duplicação e a exportação. O link abre a ficha conforme as permissões atuais. PV, PE e SAN podem ser editados diretamente enquanto outra aba está aberta. O controle de quantidade ao lado dos botões aplica o ajuste selecionado ao valor atual.

Quando a campanha tem regras de Ordem gravadas, uma criação com o campo NEX ausente recebe o NEX inicial da configuração. A API verifica o teto de criação para valores informados. A patente inicial é preenchida quando o modelo declara esse campo e a criação o omite.

A ficha pode sugerir os máximos básicos de PV, PE e SAN de Combatente, Especialista e Ocultista. A ação **Aplicar máximos básicos** mantém cada recurso atual até o limite do novo máximo. O mestre e o jogador registram os recursos iniciais e os benefícios provenientes de outras fontes.

Em **Progressão**, abra **Distribuição e aumentos de atributo** e registre 9 pontos no total. Cada atributo pode começar entre 0 e 3. Apenas um pode ficar em 0. Para registrar uma distribuição em ficha existente, use os valores iniciais que já estão preenchidos. A distribuição substitui os valores quando os cinco atributos ainda estão no padrão de criação.

Em **Treinamento de perícias**, selecione a origem e as perícias exigidas pela classe. As origens do Livro de Regras e de Sobrevivendo ao Horror preenchem as concessões fixas. Escolhas abertas, como a segunda perícia de Profetizado, dependem da mesa. Se uma perícia da classe já veio da origem, selecione outra no grupo de escolhas livres. Registre a distribuição para aplicar os graus às rolagens.

Em **Inventário**, pesquise as referências de equipamento por nome e fonte ou informe espaços, categoria efetiva e quantidade. **Armazenar** libera os espaços ocupados na ficha. **Carregar** contabiliza as unidades e verifica o máximo. O inventário mostra a referência de crédito e compara as requisições presentes com os limites da patente. A ação **Registrar patente** fica em **Geral → Condições, recursos e interlúdio** e requer permissão de mestre em campanha.

A matriz acompanha os poderes de origem e os catálogos de trilhas, poderes, rituais e equipamentos. [Matriz de rastreabilidade](RULES_TRACEABILITY.md)

## Compêndio e vínculos

Abra **Compêndio da ficha** acima da aba atual. A busca aceita palavras sem acentos, inclusive o nome da habilidade de origem. Filtre por fonte, categoria ou elemento. **Adicionar ao inventário** cria uma unidade com a referência do catálogo sem descartar o rascunho do formulário. Em **Rituais**, confirme o aprendizado separadamente. Para a origem, confirme as escolhas de treinamento na Progressão.

Para **Amalgamado**, registre a distribuição inicial e peça ao mestre da campanha que confirme a origem e abra **Duas consciências**. O segundo perfil usa os mesmos atributos físicos. Escolha nome, classe, distribuição mental e perícias. Confira os menores máximos básicos antes de vincular. Se algum valor atual exceder o novo máximo, faça o ajuste manual primeiro.

## Seleção da edição e revisão

Nova ficha usa os resumos de `GET /api/systems/catalog`. O identificador selecionado segue para a criação livre ou guiada. Uma campanha determina sua própria edição. O assistente de Ordem permite voltar pelas etapas e rever o resumo antes da criação. Rascunhos continuam no navegador. Abrir uma ficha e trocar para modo sessão não deve gravar mudanças. Em Gestão, confira a edição. Na composição de máximos, confira as diferenças antes de substituir ou fixar valores. Um zero antigo no deslocamento requer revisão humana.
