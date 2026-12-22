-- =============================================================================
-- EVENTO_PMM — Script 04: Consultas otimizadas em SEMAD.IMPORTACAO_LOG
-- SOMENTE LEITURA (SELECT). Nenhum DDL/DML é executado em SEMAD.*.
-- A aplicação utiliza exclusivamente bind parameters (:param) via node-oracledb.
-- =============================================================================

-- 1. Busca deduplicada por texto (scope="all": NOME ou TX_LOTACAO), apenas ativos (A0)
--    Filtros são empurrados para dentro do CTE antes do ROW_NUMBER(), evitando
--    ordenar/particionar toda a tabela (~91k-256k linhas).
/*
WITH filtered AS (
  SELECT
    ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO,
    ROW_NUMBER() OVER (
      PARTITION BY NVL(CPF, 'ID:' || TO_CHAR(ID_LOG))
      ORDER BY DATA_LOG DESC NULLS LAST,
               ID_LOG DESC
    ) AS rn
  FROM SEMAD.IMPORTACAO_LOG
  WHERE SITUACAO = 'A0'
    AND (
      UPPER(NOME) LIKE :termUpper ESCAPE '\'
      OR UPPER(TX_LOTACAO) LIKE :termUpper ESCAPE '\'
    )
)
SELECT ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO
  FROM filtered
 WHERE rn = 1
 ORDER BY NOME ASC
 FETCH FIRST :limit ROWS ONLY;
*/

-- 2. Busca deduplicada por texto no pré-formulário (scope="cpf_or_name": apenas NOME)
/*
WITH filtered AS (
  SELECT
    ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO,
    ROW_NUMBER() OVER (
      PARTITION BY NVL(CPF, 'ID:' || TO_CHAR(ID_LOG))
      ORDER BY DATA_LOG DESC NULLS LAST,
               ID_LOG DESC
    ) AS rn
  FROM SEMAD.IMPORTACAO_LOG
  WHERE SITUACAO = 'A0'
    AND UPPER(NOME) LIKE :termUpper ESCAPE '\'
)
SELECT ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO
  FROM filtered
 WHERE rn = 1
 ORDER BY NOME ASC
 FETCH FIRST :limit ROWS ONLY;
*/

-- 3. Busca deduplicada por CPF exato (11 dígitos) — usa IX_IMPORTACAO_LOG_CPF
/*
WITH filtered AS (
  SELECT
    ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO,
    ROW_NUMBER() OVER (
      PARTITION BY NVL(CPF, 'ID:' || TO_CHAR(ID_LOG))
      ORDER BY DATA_LOG DESC NULLS LAST,
               ID_LOG DESC
    ) AS rn
  FROM SEMAD.IMPORTACAO_LOG
  WHERE SITUACAO = 'A0'
    AND CPF IN (:cpfExact, :cpfFormatted)
)
SELECT ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO
  FROM filtered
 WHERE rn = 1
 ORDER BY NOME ASC
 FETCH FIRST :limit ROWS ONLY;
*/

-- 4. Busca deduplicada por prefixo de CPF (3..10 dígitos) — usa IX_IMPORTACAO_LOG_CPF
/*
WITH filtered AS (
  SELECT
    ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO,
    ROW_NUMBER() OVER (
      PARTITION BY NVL(CPF, 'ID:' || TO_CHAR(ID_LOG))
      ORDER BY DATA_LOG DESC NULLS LAST,
               ID_LOG DESC
    ) AS rn
  FROM SEMAD.IMPORTACAO_LOG
  WHERE SITUACAO = 'A0'
    AND CPF LIKE :digitsPrefix ESCAPE '\'
)
SELECT ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO
  FROM filtered
 WHERE rn = 1
 ORDER BY NOME ASC
 FETCH FIRST :limit ROWS ONLY;
*/

-- 5. Reconsulta de confirmação por ID_LOG no momento da importação
/*
SELECT ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO
  FROM SEMAD.IMPORTACAO_LOG
 WHERE ID_LOG IN (:id0, :id1, :id2);
*/

-- 6. Consulta individual por CPF exato (pré-formulário) — usa IX_IMPORTACAO_LOG_CPF
/*
SELECT ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO
  FROM SEMAD.IMPORTACAO_LOG
 WHERE CPF IN (:cpf, :cpfFormatted)
 ORDER BY CASE WHEN SITUACAO = 'A0' THEN 0 ELSE 1 END,
          DATA_LOG DESC NULLS LAST,
          ID_LOG DESC
 FETCH FIRST 1 ROWS ONLY;
*/
