# Prompt de Plano e Implementação — Plataforma Modular de Eventos PMM

> Use este arquivo como prompt mestre para planejar e executar a evolução do `evento-pmm` para uma plataforma genérica e modular de eventos (**mobile-first**), dividida em fases e sub-sessões independentes.

---

## Prompt Mestre (copiar e colar em uma nova sessão)

```text
Você vai evoluir o projeto `evento-pmm` (React + Vite + Tailwind + Express + TypeScript + Oracle 19c) para uma plataforma genérica e modular de eventos, onde cada evento criado é único e ativa somente os módulos necessários ("se houver ou não").

### Referências visuais aprovadas (fonte da verdade de UX)
- `docs/mocks/01-central-criacao-evento.html` — Hub multi-evento + Wizard em 3 passos (mobile-first)
- `docs/mocks/02-painel-evento-modular.html` — Painel adaptativo por módulo + Estúdio de Crachás + Buffet + Número da Sorte / Impressora Bluetooth / Pulseira + Certificados + Cerimonial + Relatórios Dinâmicos
- `docs/mocks/03-portal-participante-cracha.html` — Portal mobile-first do participante (inscrição condicional, crachá digital, meu número da sorte, vouchers de buffet/kit, programação, certificado e NPS)

### Catálogo dos 14 módulos ativáveis por evento
Essenciais:
1. `inscricao` — Inscrição & Formulário Dinâmico (aberta, pré-cadastrada, aprovação, LGPD)
2. `checkin` — Check-in & QR Code (QR, busca CPF/nome, contingência)

Pessoas & Acesso:
3. `cracha` — Crachá Digital / Impresso (Servidor, VIP, Palestrante, Imprensa, Staff; térmica 100×150mm ou A4)
4. `convidados` — Convidados & Acompanhantes (limite configurável, check-in individual, VIP/Autoridade)
5. `acessibilidade` — Acessibilidade LBI (Libras, mobilidade reduzida, assento reservado, vaga PCD)

Experiência & Logística:
6. `buffet` — Buffet & Alimentação (turnos, alergias/restrições, voucher por QR, mapa para cozinha)
7. `kits` — Kits & Uniformes/Blusas (tamanho, modelagem, retirada no balcão)
8. `programacao` — Programação & Salas (trilhas, horários, lotação, check-in por sessão)

Palco & Engajamento:
9. `sorteio` — Sorteio 3D + Número da Sorte + Impressora Bluetooth (Ticket 58mm / Pulseira Tyvek) + Voz
10. `cerimonial` — Cerimonial & Protocolo (precedência de mesa diretora e roteiro minuto a minuto)
11. `enquetes` — Enquetes & Perguntas ao Vivo (com ou sem moderação)
12. `album` — Álbum / Mural de Fotos (marca d'água oficial)

Pós-Evento:
13. `certificados` — Certificados Digitais (PDF por frequência mínima, carga horária, QR de autenticidade)
14. `nps` — Pesquisa de Satisfação / NPS

### Regras obrigatórias do projeto
1. **Mobile-first real**: CSS base para 360px+, alvos de toque >= 44px, `safe-area-inset`, listas em cards no mobile (zero overflow horizontal), navegação na zona do polegar (`bottom-nav`) e bottom-sheets para menus/toggles. Expansão progressiva para tablet (`768px+`) e desktop (`1080px+`).
2. **Retrocompatibilidade**: campanhas legadas (ex.: `data/campaigns/dsti-2026.json`) sem o campo `modules` devem continuar funcionando com defaults equivalentes ao comportamento atual (com `sorteio`, `kits`, `buffet`, `convidados` e `checkin` ativos).
3. **Banco Oracle (`sql/`)**:
   - Produção (`prd`, `SEMADPR`): **somente leitura**. Nunca executar DML/DDL em produção; sempre entregar scripts `.sql` para execução manual.
   - Dev/Hom (`dev`, `hom`, `SEMADDV`, `SEMADHM`): antes de executar qualquer DML/DDL via SQLcl, apresentar o SQL exato e aguardar aprovação explícita.
4. **Qualidade & ESLint**: respeitar `eslint.config.mjs` (`max-lines: 800`, `max-lines-per-function: 50`, `max-depth: 4`). Fatiar em submódulos e hooks coesos; não criar arquivos monolíticos.
5. **ElevenLabs / TTS**: se tocar em qualquer código de voz/TTS (`server/elevenlabsTts.ts`, vozes, áudio), ler `.agents/skills/text-to-speech/SKILL.md` antes de editar (conforme `AGENTS.md`).
6. **Segurança & LGPD**: manter validação Zod, sanitização de uploads/SVG, `rateLimit`, autorização por role (`ADMIN`, `OPERADOR`, `AUDITOR`), e logs em `EVT_AUDITORIA` sem vazar PII ou chaves.
7. **Validação obrigatória ao fim de cada sub-sessão**: rodar e deixar verde:
   - `npm run check`
   - `npm run lint`
   - `npm test`
   - `npm run build` (no fechamento de cada fase)

### Modo de trabalho
- Execute **UMA fase/sub-sessão por vez**, com escopo fechado e commit isolado ao concluir.
- Antes de codar cada fase, confirme:
  1. arquivos exatos que serão criados/alterados,
  2. riscos de compatibilidade,
  3. testes unitários/integração que cobrirão a mudança.
- Não avance para a próxima fase sem minha aprovação explícita.
```

---

## Mapa de Fases e Sub-sessões

| Fase | Nome | Sub-sessões | Entrega verificável |
| --- | --- | --- | --- |
| **1** | Contrato Modular, Flags & SQL | `1A`, `1B` | Schema Zod `modules`, presets, script `.sql` Oracle e API de config |
| **2** | Hub & Wizard de Criação | `2A`, `2B` | Hub mobile-first + wizard 3 passos com preview ao vivo |
| **3** | Painel Adaptativo & Portal | `3A`, `3B` | Menu/tabs por módulo + inscrição dinâmica mobile-first |
| **4** | Crachás, VIPs & Acessibilidade | `4A`, `4B` | Credencial digital QR + impressão + acompanhantes/LBI |
| **5** | Buffet, Dietas & Vouchers | `5A`, `5B` | Mapa da cozinha + baixa de voucher por QR |
| **6** | Número da Sorte & Impressora BT | `6A`, `6B` | Geração de nº da sorte + driver Bluetooth (Ticket/Pulseira) + fallback |
| **7** | Conteúdo, Pós-Evento & Relatórios | `7A`, `7B`, `7C` | Agenda/Cerimonial + Certificados/NPS + Excel/PDF dinâmicos |

---

## Prompts Prontos por Sub-sessão

### Fase 1 — Contrato Modular, Feature Flags & Migração SQL

#### Sub-sessão `1A` — Schema Zod e Presets (`shared/`)
```text
Execute a Sub-sessão 1A do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Escopo:
- Criar `shared/campaign/modulesSchema.ts` com Zod para os 14 módulos (`enabled` + `config` tipada por módulo, ex.: modo de inscrição, limite de acompanhantes, mídia do crachá, turnos de buffet, regra de número da sorte com prefixo/modo/mídia BT, frequência mínima de certificado).
- Criar presets: `confra`, `seminario`, `cerimonia`, `oficina`, `livre` + função `resolveCampaignModules(campaign)` com fallback retrocompatível para campanhas legadas.
- Integrar `modules` opcional em `CampaignSchema` e `CampaignSummarySchema` (`shared/campaign/campaignEntities.ts`).
- Criar testes unitários em `shared/campaign/modulesSchema.test.ts` cobrindo defaults legados, presets e validação de borda.

Não altere UI nem banco nesta sub-sessão. Finalize rodando `npm run check && npm run lint && npm test`.
```

#### Sub-sessão `1B` — Script SQL Oracle & API de Configuração (`sql/`, `server/`)
```text
Execute a Sub-sessão 1B do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Escopo:
- Criar `sql/06_modular_events_migration.sql` (compatível Oracle 19c / WE8MSWIN1252) adicionando `JSON_MODULOS CLOB` (check `IS JSON`) em `EVT_EVENTO` e modelando tabelas opcionais para: `EVT_CONVIDADO`, `EVT_VOUCHER_BUFFET`, `EVT_SESSAO`, `EVT_SESSAO_PRESENCA`, `EVT_CERTIFICADO`, `EVT_NUMERO_SORTE`, `EVT_PESQUISA_NPS` (NÃO execute no banco — apenas entregue o arquivo `.sql`).
- Atualizar `server/storage/campaignStore.ts` e `server/routes/campaigns/crudRoutes.ts` para criar/ler/atualizar `modules` e aceitar `presetId` na criação do evento.
- Registrar alteração de módulos em `EVT_AUDITORIA` (`auditLogger`).
- Adicionar testes em `server/routes/campaigns/` cobrindo criação via preset, toggle de módulo e leitura retrocompatível de `dsti-2026`.

Finalize rodando `npm run check && npm run lint && npm test && npm run build`.
```

---

### Fase 2 — Hub Multi-Evento & Wizard Modular (Mobile-First)

#### Sub-sessão `2A` — Hub Mobile-First (`CampaignHub.tsx`)
```text
Execute a Sub-sessão 2A do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: `docs/mocks/01-central-criacao-evento.html` (aba Hub).
Escopo:
- Evoluir `client/src/pages/CampaignHub.tsx` (e `HubLayout.tsx` se necessário) com layout mobile-first real: cards empilhados em 1 col no mobile -> 2 col tablet/desktop, chips de módulos ativos/desativados, filtro por status, busca e `bottom-nav` mobile.
- Manter respeito a `max-lines: 800` e `max-lines-per-function: 50` extraindo componentes coesos em `client/src/components/hub/`.

Finalize rodando `npm run check && npm run lint && npm test`.
```

#### Sub-sessão `2B` — Wizard de Criação em 3 Passos
```text
Execute a Sub-sessão 2B do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: `docs/mocks/01-central-criacao-evento.html` (Wizard).
Escopo:
- Criar wizard mobile-first em 3 passos (carrossel horizontal de presets + identidade -> toggles dos 14 módulos com sub-configs -> resumo e preview do menu/formulário gerado).
- Conectar ao endpoint `POST /api/campaigns` enviando `presetId` e `modules`.
- Garantir touch targets >= 44px e zero overflow em 360px.

Finalize rodando `npm run check && npm run lint && npm test && npm run build`.
```

---

### Fase 3 — Shell do Painel Modular & Portal do Participante Adaptativo

#### Sub-sessão `3A` — Painel Adaptativo do Evento
```text
Execute a Sub-sessão 3A do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: `docs/mocks/02-painel-evento-modular.html` (shell + Visão Geral + sheet Módulos).
Escopo:
- Criar layout modular do evento (`/evento/:slug/painel` ou evolução integrada às rotas atuais) exibindo apenas abas de módulos ativos:
  - Mobile: `tab-strip` horizontal + `bottom-nav` + bottom-sheet `Módulos` (para `ADMIN`/`OPERADOR` ligar/desligar ao vivo).
  - Desktop (`>= 1080px`): sidebar adaptativa.
- Bloquear acesso direto por URL a rota de módulo desligado com estado vazio claro.

Finalize rodando `npm run check && npm run lint && npm test`.
```

#### Sub-sessão `3B` — Formulário & Check-in Dinâmicos (`PreRegistrationPage`, `CheckinPage`)
```text
Execute a Sub-sessão 3B do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: `docs/mocks/03-portal-participante-cracha.html` (aba Inscrição).
Escopo:
- Adaptar `client/src/pages/PreRegistrationPage.tsx` e `server/routes/preRegistration.ts` para exibir e validar somente seções ligadas em `campaign.modules`: `kits` (blusa/modelagem), `buffet` (restrições/alergias), `convidados` (acompanhante), `acessibilidade` (LBI), além dos campos essenciais + consentimento LGPD obrigatório.
- Atualizar `ParticipantsControlPage.tsx` para mostrar cards no mobile com tags dinâmicas por módulo ativo.
- Adicionar testes de validação condicional no servidor (ex.: não exigir `tamanhoBlusa` quando `kits` desligado).

Finalize rodando `npm run check && npm run lint && npm test && npm run build`.
```

---

### Fase 4 — Crachá Digital/Impresso, Convidados VIP & Acessibilidade

#### Sub-sessão `4A` — Credencial Digital QR & Estúdio de Crachás
```text
Execute a Sub-sessão 4A do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: Mock 02 (aba Crachás) e Mock 03 (aba Crachá).
Escopo:
- Criar rota pública mobile-first `/evento/:slug/credencial` (QR único do participante, categoria, setor/mesa e selos condicionais).
- Criar Estúdio/Fila de impressão de crachás com categorias (`Servidor`, `VIP`, `Palestrante`, `Imprensa`, `Staff`) e templates de impressão (`A4` 8 por folha e `térmica 100×150mm`).

Finalize rodando `npm run check && npm run lint && npm test`.
```

#### Sub-sessão `4B` — Convidados, Acompanhantes & Acessibilidade (LBI)
```text
Execute a Sub-sessão 4B do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Escopo:
- Permitir múltiplos acompanhantes conforme limite do módulo `convidados`, com check-in individual e marcação de categoria (`VIP`, `Autoridade`, `Imprensa`, `Convidado`).
- Persistir e exibir demandas de `acessibilidade` LBI (Libras, mobilidade reduzida, assento reservado, vaga PCD) com contador operacional no painel.

Finalize rodando `npm run check && npm run lint && npm test && npm run build`.
```

---

### Fase 5 — Buffet, Dietas & Vouchers por QR

#### Sub-sessão `5A` — Turnos, Alertas Críticos & Mapa da Cozinha
```text
Execute a Sub-sessão 5A do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: Mock 02 (aba Buffet).
Escopo:
- CRUD de turnos/refeições (coffee, almoço, coquetel, jantar), consolidação automática de cabeças (titulares + acompanhantes confirmados) e lista crítica de alergias/restrições.
- Exportação dedicada do Mapa do Buffet (PDF enxuto pronto para cozinha/catering).

Finalize rodando `npm run check && npm run lint && npm test`.
```

#### Sub-sessão `5B` — Vouchers Digitais & Leitura na Fila
```text
Execute a Sub-sessão 5B do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: Mock 03 (Meus Vouchers de Buffet na credencial).
Escopo:
- Exibir vouchers por turno no portal do participante (quando `buffet` ativo).
- Criar tela mobile de leitura rápida de QR para dar baixa idempotente no voucher (evitar consumo duplicado) e atualizar barras de progresso em tempo real.

Finalize rodando `npm run check && npm run lint && npm test && npm run build`.
```

---

### Fase 6 — Sorteio: Número da Sorte & Impressora Bluetooth (Ticket / Pulseira)

#### Sub-sessão `6A` — Número da Sorte no Backend, Palco & Portal
```text
Execute a Sub-sessão 6A do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: Mock 02 (aba Sorteio & Nº da Sorte) e Mock 03 (card Meu Número da Sorte).
Escopo:
- Implementar geração de Número da Sorte (prefixo editável, modo `sequencial` ou `aleatório`, único por evento, disparo automático no check-in ou em lote).
- Exibir o número no palco/auditoria de sorteios existente e no portal mobile do participante.
- Controlar status (`gerado`, `impresso`, `reimpresso`, `invalidado`) com fila e histórico.
- Atenção: se alterar anúncio de voz/TTS, leia `.agents/skills/text-to-speech/SKILL.md` antes.

Finalize rodando `npm run check && npm run lint && npm test`.
```

#### Sub-sessão `6B` — Impressora Bluetooth (ESC/POS) & Pulseiras com Fallback
```text
Execute a Sub-sessão 6B do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: Mock 02 (barra Bluetooth + preview Ticket 58mm / Pulseira Tyvek).
Escopo:
- Criar módulo cliente isolado `client/src/lib/thermalPrinter.ts` usando `Web Bluetooth` (ESC/POS) com geradores puros para:
  - Ticket térmico 58mm (cabeçalho do evento, nº da sorte grande, nome, setor, QR).
  - Pulseira Tyvek (faixa horizontal compacta com nome, setor e nº da sorte).
- Incluir simulação/preview quando não há impressora pareada e **fallback automático de impressão via PDF/AirPrint (`window.print`)** para dispositivos sem `Web Bluetooth` (ex.: iOS Safari).
- Cobrir formatação ESC/POS e geração de códigos com testes unitários.

Finalize rodando `npm run check && npm run lint && npm test && npm run build`.
```

---

### Fase 7 — Conteúdo, Pós-Evento & Relatórios Dinâmicos

#### Sub-sessão `7A` — Programação/Salas & Cerimonial/Protocolo
```text
Execute a Sub-sessão 7A do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: Mock 02 (Programação + Cerimonial) e Mock 03 (Agenda).
Escopo:
- Programação: CRUD de sessões/trilhas/salas com lotação, lista de espera opcional e check-in por sessão.
- Cerimonial: tabela de precedência de mesa diretora (ordem, autoridade, órgão, confirmação, tempo de fala) e roteiro minuto a minuto imprimível.

Finalize rodando `npm run check && npm run lint && npm test`.
```

#### Sub-sessão `7B` — Certificados Digitais & Pesquisa NPS
```text
Execute a Sub-sessão 7B do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: Mock 02 (Certificados) e Mock 03 (aba Pós).
Escopo:
- Certificados PDF (`pdfkit`) com brasão/logo do evento, carga horária, regra de frequência mínima e código/QR com rota pública de validação de autenticidade.
- Pesquisa rápida NPS (nota 1–5 + comentário opcional), liberação automática pós-evento e resumo no painel.

Finalize rodando `npm run check && npm run lint && npm test`.
```

#### Sub-sessão `7C` — Relatórios Dinâmicos & Auditoria Final
```text
Execute a Sub-sessão 7C do plano `docs/plans/prompt-plataforma-eventos-modular.md`.

Base visual: Mock 02 (aba Relatórios).
Escopo:
- Refatorar `server/routes/reports.ts` e `client/src/pages/ReportsPage.tsx` para gerar cards, abas Excel (`.xlsx`) e seções PDF **exclusivamente** para os módulos ativos no evento.
- Validar trilha de auditoria (`EVT_AUDITORIA`), checar compatibilidade com `dsti-2026`, testar responsividade em 360px/768px/1280px e atualizar `ARCHITECTURE.md`.

Finalize rodando `npm run check && npm run lint && npm test && npm run build`.
```

---

## Checklist de Fechamento de Cada Sub-sessão
- [ ] Mobile-first testado em `360px–390px` (zero scroll horizontal, toques >= 44px)
- [ ] Nenhum módulo desligado vaza menu, coluna, aba ou validação
- [ ] `npm run check` verde
- [ ] `npm run lint` verde (respeitando `max-lines` e `max-lines-per-function`)
- [ ] `npm test` verde (novos testes para regras de negócio adicionadas)
- [ ] `npm run build` verde no fechamento da fase
- [ ] Scripts `.sql` entregues sem executar DDL/DML em produção
