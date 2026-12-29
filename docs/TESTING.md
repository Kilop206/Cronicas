# Validação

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
