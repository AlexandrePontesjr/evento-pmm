-- =============================================================================
-- EVENTO_PMM — Script 01: Criação do Schema/Usuário e Grants de Leitura (SEMAD)
-- Oracle 19c | Charset banco: WE8MSWIN1252
-- ATENÇÃO: Executar manualmente por DBA / usuário privilegiado.
-- Substituir <SENHA_EVENTO_PMM> antes de executar.
-- =============================================================================

-- 1. Criação do usuário / schema
CREATE USER EVENTO_PMM IDENTIFIED BY "<SENHA_EVENTO_PMM>"
  DEFAULT TABLESPACE USERS
  TEMPORARY TABLESPACE TEMP
  QUOTA UNLIMITED ON USERS;

-- 2. Privilégios mínimos de sessão e criação de objetos próprios
GRANT CREATE SESSION TO EVENTO_PMM;
GRANT CREATE TABLE TO EVENTO_PMM;
GRANT CREATE SEQUENCE TO EVENTO_PMM;
GRANT CREATE VIEW TO EVENTO_PMM;
GRANT CREATE PROCEDURE TO EVENTO_PMM;

-- 3. Grants SOMENTE LEITURA nas tabelas de autenticação e pré-carga (SEMAD)
GRANT SELECT ON SEMAD.USUARIO TO EVENTO_PMM;
GRANT SELECT ON SEMAD.PESSOA TO EVENTO_PMM;
GRANT SELECT ON SEMAD.PESSOA_FISICA TO EVENTO_PMM;
GRANT SELECT ON SEMAD.MATRICULA_PE TO EVENTO_PMM;
GRANT SELECT ON SEMAD.IDENT_FUNCIONAL_PE TO EVENTO_PMM;
GRANT SELECT ON SEMAD.FUNCIONARIO_PE TO EVENTO_PMM;
GRANT SELECT ON SEMAD.IMPORTACAO_LOG TO EVENTO_PMM;

-- 4. Grant opcional para registro central de acesso (Portal PMM)
-- Caso utilize ORACLE_SYSTEM_ID cadastrado na tabela de sistemas:
-- GRANT INSERT ON SEMAD.REGISTRO_ACESSO TO EVENTO_PMM;
-- GRANT EXECUTE ON SEMAD.F_G_PK_REGISTRO_ACESSO TO EVENTO_PMM;
