-- =============================================================================
-- EVENTO_PMM — Script 05: Recomendações manuais de Tuning para SEMAD.IMPORTACAO_LOG
-- ATENÇÃO: Executar MANUALMENTE pelo DBA (não é executado pela aplicação).
-- =============================================================================
-- Diagnóstico observado em produção (SEMADPR):
--   - Tabela SEMAD.IMPORTACAO_LOG: 152 MB (19.456 blocos), ~91.723 linhas,
--     contendo 4 colunas CLOB (JSON_*).
--   - 100% dos CPFs estão gravados com 11 dígitos numéricos puros (sem máscara).
--   - Índices existentes: PK_IMPORTACAO_LOG (ID_LOG),
--     IX_IMPORTACAO_LOG_CPF (CPF - 4 MB), IX_IMPORTACAO_LOG_ID_IMP (ID_IMPORTACAO - 3 MB).
--   - Estatísticas ausentes: LAST_ANALYZED está NULL em ALL_TABLES.
-- =============================================================================

-- 1. Coletar estatísticas atualizadas da tabela e dos índices
--    (Melhora imediatamente os planos escolhidos pelo otimizador CBO)
BEGIN
  DBMS_STATS.GATHER_TABLE_STATS(
    ownname          => 'SEMAD',
    tabname          => 'IMPORTACAO_LOG',
    estimate_percent => DBMS_STATS.AUTO_SAMPLE_SIZE,
    cascade          => TRUE
  );
END;
/

-- 2. Índice baseado em função para acelerar busca por NOME (%termo%)
--    Permite INDEX FAST FULL SCAN (~4 MB) em vez de FULL TABLE SCAN (152 MB com CLOBs).
--    Usar ONLINE em produção para não bloquear cargas de importação.
CREATE INDEX SEMAD.IX_IMPORTACAO_LOG_NOME_SIT
  ON SEMAD.IMPORTACAO_LOG (UPPER(NOME), SITUACAO, CPF, DATA_LOG, ID_LOG)
  ONLINE;

-- 3. (Opcional) Índice para acelerar busca por TX_LOTACAO (%termo%) na tela administrativa
--    Nota: em SEMADDV e SEMADPR, TX_LOTACAO é coluna virtual (JSON_VALUE sobre o CLOB
--    JSON_FUNCIONAL), portanto não pode ser usada dentro de UPPER() no índice (ORA-54034).
--    Indexá-la diretamente materializa o valor no B-tree e evita parse do CLOB por linha.
CREATE INDEX SEMAD.IX_IMPORTACAO_LOG_LOT_SIT
  ON SEMAD.IMPORTACAO_LOG (TX_LOTACAO, SITUACAO, CPF, DATA_LOG, ID_LOG)
  ONLINE;

-- 4. (Opcional) Índice para busca rápida por prefixo/parte de matrícula
CREATE INDEX SEMAD.IX_IMPORTACAO_LOG_MAT_UPPER
  ON SEMAD.IMPORTACAO_LOG (UPPER(TX_MATRICULA), SITUACAO)
  ONLINE;
