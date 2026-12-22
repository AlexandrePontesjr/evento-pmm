-- =============================================================================
-- EVENTO_PMM — Script 03: Seed Inicial de Desenvolvimento (OPCIONAL)
-- Substitua 'ADMIN_LOGIN_AQUI' pelo TX_LOGIN real existente em SEMAD.USUARIO.
-- =============================================================================

INSERT INTO EVENTO_PMM.EVT_USUARIO_PERFIL (TX_LOGIN, TX_NOME, CS_PERFIL, FL_ATIVO)
VALUES (UPPER('ADMIN_LOGIN_AQUI'), 'Administrador Inicial', 'ADMIN', 1);

COMMIT;
