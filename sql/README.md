# Scripts SQL — Schema `EVENTO_PMM` (Oracle 19c)

Estes scripts **não são executados automaticamente** pela aplicação. Revise e execute manualmente no ambiente desejado:

1. `01_create_schema.sql` — executar como DBA / usuário com privilégio `CREATE USER` e `GRANT`. Cria `EVENTO_PMM` e concede apenas `SELECT` nas tabelas de autenticação e pré-carga (`SEMAD.USUARIO`, `SEMAD.PESSOA`, `SEMAD.PESSOA_FISICA`, `SEMAD.MATRICULA_PE`, `SEMAD.IDENT_FUNCIONAL_PE`, `SEMAD.FUNCIONARIO_PE`, `SEMAD.IMPORTACAO_LOG`).
2. `02_create_tables.sql` — cria as tabelas `EVT_*`, constraints, chaves únicas e índices (incluindo `EVT_PARTICIPANTE` com campos de blusa, alergia/intolerância, restrição alimentar, acompanhante e consentimento LGPD, e `EVT_AUDITORIA` com IP, User-Agent e geolocalização).
3. `03_seed_dev.sql` — opcional: cadastra o primeiro `ADMIN` em `EVENTO_PMM.EVT_USUARIO_PERFIL` (também é possível definir via `.env` em `INITIAL_ADMIN_LOGINS`).

## Observações
- Charset do banco `SEMADDV`: `WE8MSWIN1252`.
- `SEMAD.IMPORTACAO_LOG` possui ~256k registros (`SITUACAO = 'A0'` para ativos). A consulta de pré-carga sempre usa **bind parameters** e seleciona o registro mais recente por `CPF`.
- Autenticação em `SEMAD.USUARIO` verifica `TX_PASSWORD` com hash MD5 legado (compatível com `vo/apps/portal-servidor`).
