# Rolagens

Use **Rolar ataque**, **Rolar dano** ou **Rolar dano crítico** na ficha de Ordem. A rolagem de ataque inclui a perícia ou o atributo do ataque e os ajustes circunstanciais. A margem de crítico fica disponível para a mesa. Dano crítico multiplica os dados-base, preserva o modificador fixo e rola os dados extras uma vez. Cada golpe de uma sequência de ameaça gera sua própria entrada.

A ameaça rola a própria parte de uma manobra. O outro participante pode rolar a oposição pela própria ficha. Presença Perturbadora apresenta somente a rolagem de dano mental e sua DT de Vontade. Para rituais de personagens, a seção de rituais aceita uma fórmula de efeito e a aba de progressão permite rolar Concentração e Custo Paranormal. O mestre registra mudanças de PV, PE, SAN e condições com os controles da ficha.

A API valida expressões com os parsers do domínio e usa sorteio uniforme por meio da biblioteca padrão do .NET. Fórmulas permitem operadores e referências numéricas explícitas. A rolagem de efeito aceita, por exemplo, `2d6+{presenca}`. A campanha pode registrar rolagens compartilhadas, privadas ou exclusivas para mestres. Rolagens pessoais são privadas.

O histórico da ficha inclui os dados individuais, o modificador e o total. Novos registros de ações de ficha identificam o personagem ou a instância de ameaça. Rolagens antigas e fórmulas avulsas da campanha continuam no histórico geral. Testes opostos continuam sendo cotejados pela mesa, e a API permite rolar sem encontro ativo.

Com **Combate Narrativo** ativo, a ficha pode calcular iniciativa e dano a partir dos mesmos atributos, bônus e fórmulas. Ações de dano narrativo trazem a média baixa dos dados e o valor fixo para crítico ×2 ou ×3. As consultas retornam o valor para a mesa sem gerar dados ou uma entrada de rolagem no histórico.
