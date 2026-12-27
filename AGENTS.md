# Crônicas

O projeto usa Angular em `web`, ASP.NET Core em `api/Chronicles.Api` e PostgreSQL. Regras ficam no domínio, casos de uso na aplicação e transações na infraestrutura. Os adaptadores HTTP e Angular reaproveitam os contratos e renderizadores do sistema.

- Leia [o motor de regras](docs/RULES_ENGINE.md) e [a matriz de rastreabilidade](docs/RULES_TRACEABILITY.md) antes de alterar regras de RPG.
- Use os materiais locais autorizados para conferir comportamento. Registre edição, seção, página, implementação e teste. Mantenha PDFs, marcas pessoais, ilustrações e trechos extraídos fora do repositório e do frontend.
- Separe comandos de rolagem e ajustes manuais de ficha. Uma rolagem de Ordem registra dados, modificadores e total. A mesa confirma acertos, consequências e mudanças de recursos.
- Preserve as versões anteriores dos sistemas e fichas. Use migrações aditivas e mantenha os testes de revisão, permissões e persistência.
- Consulte [os comandos de validação](docs/TESTING.md). Use PostgreSQL descartável e origens de loopback para os testes de integração.
