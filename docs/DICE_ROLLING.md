# Rolagens

**Saldos temporários.** Clique na sigla PV, PE ou SAN ao lado da barra, informe o saldo temporário e confirme. O botão de subtração e o gasto confirmado de PE priorizam os temporários. Digitar diretamente no valor atual corrige o saldo comum. A duração padrão é a cena. Marque **Outra duração** e ajuste o saldo manualmente para exceções. Cada recurso tem um saldo temporário único.

**Rituais.** Selecione a forma para consultar custo e requisitos. Quando houver mais de um efeito rolável, o painel separa as fórmulas. Em Banquete de Espinhos, por exemplo, a mesa confirma o gatilho antes de rolar a cura em separado. Em Roleta de Cores, use o dado de cor e a rolagem adicional de dano nos momentos apropriados. Nenhum desses testes altera recursos.

Use **Rolar ataque**, **Rolar dano** ou **Rolar dano crítico** na ficha de Ordem. A rolagem de ataque inclui a perícia ou o atributo do ataque e os ajustes circunstanciais. A margem de crítico fica disponível para a mesa. Dano crítico multiplica os dados-base, preserva o modificador fixo e rola os dados extras uma vez. Cada golpe de uma sequência de ameaça gera sua própria entrada.

A barra **Rolagens** acompanha todas as abas. Expanda para consultar a ficha e a origem de cada teste, os dados mantidos e descartados, o modificador e a visibilidade. No campo **Expressão**, role combinações como `2d20kl1+1d6-2`. **Usar esta fórmula** preenche o campo com uma rolagem anterior. O servidor registra a ficha como origem sem criar uma revisão de seus dados.

Na tabela de **Perícias**, use **Ajuste** para um modificador circunstancial. O valor acompanha os testes daquela perícia até ser mudado ou a ficha ser reaberta. A composição permanente e a prévia do motor ficam na linha expansível.

Em **Combate → Catálogo de armas**, pesquise a arma, consulte a fonte e escolha o modo quando houver alternativa de empunhadura ou arremesso. **Adicionar ataque à ficha** copia a fórmula, a perícia, a margem e o multiplicador para a tabela editável. Use **Inventário** para controlar os itens e as munições.

Ao adicionar um ataque, selecione modificações compatíveis na arma e na munição. Cruel acrescenta dano fixo. Perigosa e Mira Laser ampliam a margem de ameaça. Calibre Grosso acrescenta um dado ao dano base. Dum Dum aumenta o multiplicador e Explosiva rola 2d6 extras uma vez, inclusive no crítico. O inventário registra as modificações por item e confere a categoria e o espaço de Discreta. O ataque guarda a fórmula escolhida, e a mesa registra o consumo das balas.

Com **Passos de Dano** ativo, informe em **Combate** o saldo dos aumentos e reduções confirmados pela mesa. O motor ajusta o dado-base antes de calcular um crítico ou a referência de Combate Narrativo. A fórmula do ataque permanece registrada com seu valor original.

A ameaça rola a própria parte de uma manobra. O outro participante pode rolar a oposição pela própria ficha. Presença Perturbadora apresenta a rolagem de dano mental e sua DT de Vontade. O mestre registra mudanças de PV, PE, SAN e condições com os controles da ficha.

Em **Rituais**, pesquise o catálogo e selecione a forma normal, discente ou verdadeira. Em um ritual conhecido, consulte o custo e a DT e role o Custo do Paranormal. Rituais de Medo exibem a perda direta de SAN. A fórmula do catálogo, quando disponível, rola um efeito individual por uso do controle. A fórmula livre e os testes de Concentração continuam disponíveis. Informe modificadores circunstanciais de Ocultismo e o custo final de PE quando a mesa confirmar um ajuste.

Com **Conjurando Rituais Desconhecidos** ativo, registre a confirmação da referência e das etapas antes de rolar Ocultismo. Em caso de falha, a mesa pode confirmar um comando separado para rolar o desastre e seus dados. O resultado fica disponível para a mesa decidir seus efeitos.

A API valida expressões com os parsers do domínio e usa sorteio uniforme por meio da biblioteca padrão do .NET. Fórmulas permitem operadores e referências numéricas explícitas. A rolagem de efeito aceita, por exemplo, `2d6+{presenca}`. A campanha pode registrar rolagens compartilhadas, privadas ou exclusivas para mestres. Rolagens pessoais são privadas.

O histórico da ficha inclui os dados individuais, o modificador e o total. Novos registros de ações de ficha identificam o personagem ou a instância de ameaça. Rolagens antigas e fórmulas avulsas da campanha continuam no histórico geral. Testes opostos continuam sendo cotejados pela mesa, e a API permite rolar sem encontro ativo.

Com **Combate Narrativo** ativo, a ficha pode calcular iniciativa e dano a partir dos mesmos atributos, bônus e fórmulas. Ações de dano narrativo trazem a média baixa dos dados e o valor fixo para crítico ×2 ou ×3. As consultas retornam o valor para a mesa sem gerar dados ou uma entrada de rolagem no histórico.

Em **Perseguições**, a ficha rola a perícia e exibe o total e a DT ou a indicação de teste oposto. Registre o resultado com **Confirmar sucesso** ou **Confirmar falha**. Esforço Extra informa a referência do custo de PV. A mesa atualiza o valor de vida nos recursos da ficha.

Em **Inventário → Projetos de engenharia**, escolha a complexidade e a instalação, informe os contadores da mesa e role a etapa. A tabela de defeitos de fabricação tem uma rolagem própria após três falhas confirmadas.

Com Usos Extras de Atributos de Estudos, a parcela positiva explícita `+{forca}` de um ataque corpo a corpo usa o dado de Força. Bônus numéricos já digitados continuam fixos. O dado adicional fica separado do multiplicador crítico da arma. Em perseguições, o teste de obstáculo ou interferência é independente de Atletismo. A mesa confirma o contexto, os resultados e as penalidades de cada participante.
