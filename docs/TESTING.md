# Validação

## Criação guiada e evolução em Ordem

Com a API de teste em loopback, o PostgreSQL descartável migrado e as dependências de web instaladas, defina `SMOKE_BASE_URL` com a origem da API e execute `node scripts/paranormal-guide-smoke.mjs`. Para incluir Chromium, defina `ORDEM_SMOKE_WEB_URL` com a origem de loopback do frontend que encaminha /api à mesma API. O script cria contas, sistema e campanha descartáveis, testa as três classes, Sobrevivendo ao Horror, Alpha & Ômega, evolução, inventário e rolagens. A etapa de navegador verifica rascunho e criação nas larguras de 390, 768 e 1440 px. Omitir a URL da web executa apenas a integração HTTP.

O teste `VerifyEstudosOrigins` percorre as 61 origens de Estudos e valida as concessões, o saldo de perícias e os controles de uso. O teste `paranormal-progression-smoke.mjs` usa a origem Paramédico. O teste `paranormal-rules-smoke.mjs` confere dano com um passo pela aba Geral e compara a ficha inteira antes e depois. O teste `paranormal-ritual-smoke.mjs` recarrega a página com um ritual fixado.

O teste de progressão também tenta registrar Amalgamado como jogador, confirma com uma conta de mestre e verifica concorrência e proteção do marcador de uso. Em Chromium, o teste de cenas cria uma ficha pessoal a partir do modelo pronto de Ordem e percorre as nove abas nas larguras de 390, 1.024 e 1.440 pixels. O servidor de prévia deve encaminhar as requisições para a mesma API configurada em `SMOKE_BASE_URL`.

Execute `node scripts/paranormal-ritual-trace.mjs` para conferir a matriz individual dos rituais. Após uma mudança validada no catálogo, atualize-a com `node scripts/paranormal-ritual-trace.mjs --write`. O teste de cenas verifica que um ajuste consome PV temporários antes dos comuns. O teste de progressão cria o segundo perfil de Amalgamado na tela do mestre e valida a alternância em celular.

Use .NET SDK 10, Node compatível com Angular 21 e PostgreSQL local descartável. Os comandos abaixo partem da raiz.

```powershell
dotnet build api/Chronicles.Api/Chronicles.Api.csproj
dotnet run --project tests/Chronicles.Rules.Tests
dotnet run --project tests/Chronicles.Architecture.Tests
npm --prefix web run lint
npm --prefix web run build
npm run test:plugins
npm run test:architecture
```

Para persistência, configure `ARCHITECTURE_TEST_DB` com uma conexão administrativa de loopback apontando para `postgres`. A suíte cria um banco próprio. Para escrever os scripts SQL gerados fora de `docs/architecture/releases`, defina `ARCHITECTURE_SQL_OUTPUT`.

```powershell
dotnet run --project tests/Chronicles.Persistence.Tests
$env:SMOKE_BASE_URL = 'http://127.0.0.1:5660'
node scripts/paranormal-rules-smoke.mjs
```

O smoke usa uma API em execução no endereço informado e cria contas, sistemas e campanhas locais. Ele verifica permissões, revisões obsoletas, limite de criação, NEX e nível separados, referências de VD, históricos de dados, rolagens sem efeitos sobre fichas, isolamento das instâncias e visibilidade de relógios. Os testes determinísticos incluem as 1.001 entradas de VD possíveis, exemplos das tabelas do Guia e danos com modificadores e críticos.

Para verificar a interface, instale o Chromium do Playwright em `web`, inicie o preview com `QUALITY_API_URL` apontando para a API de teste e defina `ORDEM_SMOKE_WEB_URL` com a origem do preview ao executar o mesmo smoke. `ORDEM_CHROMIUM` aceita o caminho de um Chromium instalado. O navegador testa ataque sem campo de alvo, acesso à ficha da instância e exibição de relógios.

O fluxo de CI e os testes de navegador existentes estão em [Desenvolvimento e testes](development/TESTING.md).

Com `SMOKE_BASE_URL` configurado, execute `node scripts/system-sheet-updates-smoke.mjs` para validar a atualização e restauração de fichas de personagens e NPCs. O teste cobre renomeações, fórmulas, dados personalizados, conflitos de revisão e a independência das instâncias em encontros.

Execute `node scripts/paranormal-progression-smoke.mjs` para validar atributos, concessões de origem, graduações, exposição, idiomas, Combate Narrativo e consultas de VD e controle contra a API. O teste confirma que os cálculos de iniciativa e dano fixo preservam a versão e os recursos da ficha. Configure `ORDEM_SMOKE_WEB_URL` para exercitar os controles no Chromium.

Com a mesma API, execute `node scripts/paranormal-inventory-smoke.mjs` para testar classificação de itens, carga fracionária, penalidades, armazenamento, permissões e escritas simultâneas. O smoke de regras inclui os contadores de chefes e a renovação na ficha da instância.

Execute `node scripts/paranormal-ritual-smoke.mjs` para validar o catálogo por campanha, as vagas de aprendizado, as aprovações e o NEX por exposição. O teste verifica que conjuração, cura, custo e desastre preservam recursos e versão. O smoke de regras verifica horda, PV e VD coletivos, multiplicador, ajustes manuais e isolamento da instância. Configure `ORDEM_SMOKE_WEB_URL` para verificar os controles em Chromium.

O smoke de regras também cria um ataque pelo catálogo, confirma uma fase no escudo do mestre e valida redução de dano e capacidade adaptativa. Verifica permissões, revisão obsoleta e isolamento entre a biblioteca e instâncias do mesmo NPC. `ParanormalCoverageTests` cobre as faixas de PV do Guia, empunhaduras e críticos com dados determinísticos.

Os testes de cobertura conferem modificações incompatíveis, duplicadas e acima da categoria IV. Os smokes de regras e inventário registram melhorias pelo formulário, conferem os dados do crítico e verificam a preservação do perfil quando um cliente antigo edita o item.

Execute `node scripts/paranormal-scene-smoke.mjs` para verificar a confirmação separada das rolagens de perseguição, a infraestrutura de Engenharia, a tabela de defeitos e a preservação de PV, PE, SAN e revisão durante as rolagens. O script também verifica a rejeição dos comandos de Ordem que alteravam os recursos por diferença. `ORDEM_SMOKE_WEB_URL` habilita a verificação desses fluxos em Chromium.

O mesmo smoke verifica o histórico de dados privados com dois usuários, rolagem de perícia com ajuste, preservação dos filtros entre abas, edição de PV e SAN com salvamento automático, navegação por teclado e largura da página em 390 e 1.440 pixels. Defina `ORDEM_SMOKE_CAPTURES` para salvar as capturas em um diretório local. Os testes determinísticos verificam também as reações defensivas e a aplicação de Passos de Dano antes do crítico.

O teste de progressão cobre vínculo, invasão do campo reservado por edição direta, perfis alternados, PE, limite de cena e rolagem sem escrita. Os testes de cenas verificam perseguição e toxicologia. O de regras confere a durabilidade de ameaças e o dado de Força. Com `ORDEM_SMOKE_WEB_URL` definido, os testes de inventário, rituais e progressão exercitam o compêndio com a API local e uma ficha persistida. Confira também a edição de inventário que estava em curso antes de adicionar um item.

Na mesma base descartável, execute também `node scripts/paranormal-content-smoke.mjs`. O teste usa as mesmas origens de loopback e, com Chromium habilitado, valida publicação privada e preparação de revisão. A suíte de persistência gera individual-homebrew-up.sql e testa duas aplicações e a proteção contra reversão com dados privados.

## Edição gerenciada de Ordem e treinamento especial

Com o PostgreSQL descartável, SMOKE_BASE_URL e ORDEM_SMOKE_WEB_URL de loopback configurados como descrito acima, execute os comandos abaixo.

```powershell
npm.cmd run test:plugins
node scripts/paranormal-edition-smoke.mjs
node scripts/paranormal-guide-smoke.mjs
node scripts/paranormal-inventory-smoke.mjs
node scripts/paranormal-rules-smoke.mjs
node scripts/paranormal-content-smoke.mjs
```

O teste de edição abre duas requisições concorrentes, preserva cópias, confere perfis pessoais, treinamento de Sobrevivente e rolagens com mudança de versão do equipamento. O teste de conteúdo confere versões aprovadas, retirada de acesso e cópia pelo compêndio. A variável da interface habilita Chromium. Sem ela só é exercitada a parte HTTP. Distribua as suítes em lotes para respeitar o limite de cadastros da instância de testes.

## Recuperação de senha

Com PostgreSQL descartável e API e preview em loopback, defina SMOKE_BASE_URL e ORDEM_SMOKE_WEB_URL como nos demais testes do Chromium. Para o cenário de entrega, inicie a API de testes com SMTP_HOST=127.0.0.1, SMTP_PORT=56587, SMTP_TLS=false, SMTP_FROM=recuperacao@example.test e sem BREVO_API_KEY. Execute `node scripts/recovery-smoke.mjs`. O processo abre uma caixa SMTP em loopback durante o teste e confere as duas partes MIME, o formulário, reenvio, reserva, sessão e login. Para testar sem provedor, reinicie a API sem as variáveis de envio e execute o mesmo script com RECOVERY_NO_EMAIL=1.

HttpQualityTests valida o contrato HTTPS sem entregar e-mail externo. IdentityRecoveryTests verifica o banco, inclusive expiração e tentativa simultânea de uso. Não use dados de produção.

## Espaço de trabalho e compartilhamento

O cenário adicional usa duas contas efêmeras, uma API local, a prévia do build Angular com proxy de mesma origem, Chromium do Playwright e PostgreSQL descartável. Use origens de loopback. O teste grava dados, incluindo cópias de encontros, e deve ficar isolado de qualquer base de uso real.

1. Compile o frontend e inicie a API com as migrações aplicadas conforme este guia.
2. Defina `QUALITY_API_URL` para a origem local da API e `QUALITY_PORT` para a porta da prévia. Inicie `node scripts/quality-preview.mjs`.
3. Defina `ORDEM_SMOKE_WEB_URL` para a origem da prévia, por exemplo `http://127.0.0.1:8199`, e `SMOKE_BASE_URL` para a origem da API. Configure `PLAYWRIGHT_BROWSERS_PATH` se o Chromium estiver instalado fora do local padrão.
4. Execute `node scripts/workspace-smoke.mjs`. A variável opcional `ORDEM_SMOKE_CAPTURES` aponta para uma pasta local ignorada pelo Git, por exemplo `.quality-local/ux-captures`. O teste verifica o tamanho do documento de 320 a 2560 px e grava exemplos em 320 e 1440 px.
5. Execute também `node scripts/paranormal-guide-smoke.mjs`, `node scripts/paranormal-scene-smoke.mjs` e `node scripts/community-privacy-smoke.mjs`. Para `node web/quality-browser.mjs`, use `QUALITY_BASE_URL` com a origem da prévia e `QUALITY_OUTPUT=../.quality-local/ux-quality/`.

Confira os códigos de saída dos processos individuais. Os cenários de navegador e de API se complementam. Verificar a largura da página não substitui a inspeção de foco, sobreposições locais, contraste ou o uso de um leitor de tela. O teste de persistência gera também os dois scripts SQL documentados no [guia de versões](architecture/releases/README.md).

## Catálogo e terceira auditoria

Com um PostgreSQL descartável em loopback, siga a configuração de ARCHITECTURE_TEST_DB e ARCHITECTURE_SQL_OUTPUT da suíte de persistência. O arquivo shared-system-catalog-up.sql contém as duas migrations após NarrativeCollaboration. O teste executa o SQL idempotente duas vezes e repete após o retorno do esquema. Não use dados reais nos comandos de smoke.

Com SMOKE_BASE_URL apontando para a API local e ORDEM_SMOKE_WEB_URL para a aplicação de teste com proxy local, execute na raiz, com Chromium instalado e contas sintéticas novas.

~~~sh
node scripts/shared-systems-smoke.mjs
node scripts/paranormal-edition-smoke.mjs
node scripts/narrative-exchange-smoke.mjs
~~~

O primeiro testa dez criadores simultâneos, uma versão fixada, perfis de Estudos e base, acesso por ID, origem, publicação e retirada de duas versões, busca e compêndio após revogação. O segundo cobre equivalência, divergência, revisão obsoleta, confirmação no Chromium, favoritos após recarregar, troca de edição do compêndio e criação pelo catálogo. O terceiro verifica 500 registros, dois usuários, conflito e formatos de intercâmbio. O worker de outbox processa até 500 entregas por ciclo em blocos de 20. O teste de persistência cobre uma sequência de 64 mudanças narrativas e um encontro, seguida de uma consulta sem reentrega. A integração mantém o limite de 12 segundos para receber o evento do escudo após a importação de 500 entradas. O CI reinicia a API descartável entre lotes para respeitar os limites de cadastro.

### Capturas sintéticas da auditoria

As capturas ilustram a revisão de layout e não provam conformidade WCAG. A ficha clara usa os dados controlados da auditoria visual. As telas de sessão, catálogo e campanha registram o ambiente local. Os fluxos de importação cobrem registros narrativos.

| Tela | Celular | Desktop |
|---|---|---|
| Sistemas | [320 px](visual-validation/terceira/systems-320.jpg) | [1440 px](visual-validation/terceira/systems-1440.jpg) |
| Painel | [320 px](visual-validation/terceira/dashboard-320.jpg) | [1440 px](visual-validation/terceira/dashboard-1440.jpg) |
| Campanha | [320 px](visual-validation/terceira/overview-320.jpg) | [1440 px](visual-validation/terceira/overview-1440.jpg) |
| Escudo | [320 px](visual-validation/terceira/campaign-screen-320.jpg) | [1440 px](visual-validation/terceira/campaign-screen-1440.jpg) |
| Compêndio | [320 px](visual-validation/terceira/compendium-320.jpg) | [1440 px](visual-validation/terceira/compendium-1440.jpg) |
| Ficha escura | [390 px](visual-validation/terceira/ordem-390.png) | [1440 px](visual-validation/terceira/ordem-1440.png) |
| Ficha clara | [390 px](visual-validation/terceira/sheet-ordem-light-390.png) | [1440 px](visual-validation/terceira/sheet-ordem-light-1440.png) |
| Criação | [390 px](visual-validation/terceira/guia-390.png) | [1440 px](visual-validation/terceira/guia-1440.png) |
| Importação | [390 px](visual-validation/terceira/importacao-390.png) | [1440 px](visual-validation/terceira/importacao-1440.png) |
