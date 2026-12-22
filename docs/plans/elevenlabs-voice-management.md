# Plano Técnico — Gerenciamento Avançado de Vozes ElevenLabs (`sorteio-pmm`)

> **Como usar este documento em uma NOVA sessão:**
> Salve este arquivo (ex.: `docs/plans/elevenlabs-voice-management.md`) e inicie a nova conversa com o prompt abaixo:
>
> ```text
> Leia obrigatoriamente `AGENTS.md`, `.agents/skills/text-to-speech/SKILL.md`, `.agents/skills/text-to-speech/references/voice-settings.md` e `C:/Users/Admin/.gemini/config/skills/padrao-projeto/SKILL.md`.
> Em seguida, execute o plano descrito em `docs/plans/elevenlabs-voice-management.md`.
> Antes de escrever código, confirme comigo as 3 perguntas de alinhamento da seção 3 e execute fase por fase, fechando cada etapa com testes automatizados verdes (`node --test --import tsx ...`), `npm run check` e `npm run build`.
> ```

---

## 1. Objetivo

Permitir configurar, sincronizar, auditar, criar e selecionar vozes da **ElevenLabs** diretamente pela interface da aplicação `sorteio-pmm`, eliminando a necessidade de copiar/colar `Voice ID` manualmente:

1. **Sincronizar e listar vozes da conta ElevenLabs** (`GET /v1/voices`) com nome, categoria (`premade`, `cloned`, `generated`, `professional`), idioma/labels e **botão de ouvir preview** (`preview_url`, custo zero de créditos).
2. **Consultar plano e saldo de créditos/caracteres** (`GET /v1/user/subscription`) na aba `/configuracoes`, sinalizando claramente limites do plano atual (ex.: Free vs planos pagos para clonagem e Voice Library).
3. **Selecionar visualmente** `Voz Principal (Botelhinho)` e `Voz Secreta (Segunda Voz)` em `/configuracoes` a partir da lista real sincronizada (mantendo opção de entrada manual de `Voice ID` como fallback).
4. **Adicionar / gerenciar vozes customizadas pela interface**:
   - **Instant Voice Clone** (`POST /v1/voices/add`, `multipart/form-data`): upload de 1 ou mais arquivos de áudio (`.mp3`, `.wav`, `.m4a`, `.webm`, `.ogg`) **e** gravação direta pelo microfone do navegador (`MediaRecorder`), com nome, descrição e opção `remove_background_noise`.
   - **Excluir voz customizada** (`DELETE /v1/voices/{voice_id}`) com confirmação (bloqueando exclusão de vozes `premade` na UI e tratando limpeza de slots se a voz excluída estava selecionada).
   - **Voice Design por descrição de texto** (`POST /v1/text-to-voice/design` + `POST /v1/text-to-voice`) — *bloco modular (Fase 5A)*.
   - **Importar da Voice Library pública** (`GET /v1/shared-voices` + `POST /v1/voices/add/{public_user_id}/{voice_id}`) com filtro por idioma `pt` e aviso explícito de requisito de plano pago para síntese via API — *bloco modular (Fase 5B)*.
5. **Ajustes finos de voz (`voice_settings`)** respeitando rigorosamente as regras de modelo da ElevenLabs (`eleven_v4` / `eleven_v4_turbo` aceitam apenas `stability` e `similarity_boost`; modelos v2/v3 aceitam também `style`, `speed` e `use_speaker_boost`).
6. **Integrar seletor de vozes sincronizadas com preview** também em:
   - `/avatares` (`client/src/components/avatars/AvatarCreateForm.tsx`);
   - Estúdio do evento `/evento/:slug/estudio` (`client/src/pages/ThemeStudio.tsx`, aba *Voz, QR & Segurança*).

---

## 2. Contexto do Projeto & Restrições Obrigatórias

### 2.1 Regras do Repositório e Skills
- **`AGENTS.md` (obrigatório):** qualquer código relacionado à ElevenLabs DEVE seguir `.agents/skills/text-to-speech/SKILL.md` e `.agents/skills/text-to-speech/references/voice-settings.md`.
- **`padrao-projeto` (Nível Médio):**
  - Arquitetura em camadas, testes unitários + testes de integração de rotas provando cada comportamento (teste visto falhar antes da implementação quando aplicável).
  - **Limites de tamanho:** arquivo ideal **200–400 linhas** (teto absoluto **800**), função ideal **≤ 30 linhas** (teto **50**), aninhamento **≤ 3** (teto **4**).
  - **Respeitar convenções existentes:** não reorganizar pastas nem refatorar arquivos já grandes fora do escopo (`ThemeStudio.tsx` já tem 1395 linhas e `AvatarCreateForm.tsx` tem 628 linhas — toda lógica nova deve ser extraída para módulos/componentes dedicados para manter edições cirúrgicas).
  - Registrar decisões arquiteturais relevantes em `ARCHITECTURE.md` ao final.

### 2.2 Stack e Convenções Atuais (Verificadas no Código)
- **Runtime:** Node.js v24+, Express `4.21`, TypeScript `5.6`, Zod `3.24`, React `18.3`, Tailwind CSS, `lucide-react`, Wouter.
- **Cliente HTTP:** `server/elevenlabsTts.ts` e `server/avatar/tripoClient.ts` usam `fetch` nativo com `fetchImpl?: typeof fetch` injetável para testes determinísticos. Não há `multer` nem `@elevenlabs/elevenlabs-js` no `package.json`.
- **Persistência de Configurações:** `server/storage/settingsStore.ts` (`FileSettingsStore`) grava `data/integration-settings.json` (fora do Git) via `atomicWriteJson` + `chmod(0o600)`.
- **Build:** `script/build.ts` usa Vite (client) + `esbuild` (server -> `dist/index.cjs`). Zero dependências novas evita problemas de bundle/allowlist.
- **Testes:** `node --test --import tsx <arquivo.test.ts>`.

### 2.3 Design System & Tema Visual
- **`/configuracoes` e `/avatares` (`HubLayout`):** tema **minimalista** de `/` — superfícies `bg-white`, bordas `border-slate-200/90`, `rounded-2xl`, `shadow-sm`, botões primários `bg-slate-900 hover:bg-slate-800 text-white` e destaque institucional `#1e7880` (`bg-[#eef8f8]` / `text-[#165e65]`). **PROIBIDO** usar classes `clay-*` ou `festive-*` nessas páginas.
- **`/evento/:slug/estudio` (`ThemeStudio.tsx`):** mantém o visual temático do estúdio (`clay-card`, `border-2 border-slate-200`, `font-bold`). O seletor reutilizável `VoicePickerSelect` deve aceitar `variant?: "minimal" | "studio"` para se adaptar nativamente aos dois contextos.

### 2.4 Segurança de Segredos e Validação
- `ELEVENLABS_API_KEY` **nunca** pode sair do servidor: nenhuma rota retorna a chave crua, nenhum erro upstream é repassado com corpo bruto que possa ecoar segredos, e `server/index.ts` não pode logar respostas sensíveis nem payloads base64 gigantes.
- Todos os parâmetros de path (`voiceId`, `publicUserId`) devem ser validados com regex estrita antes de compor URLs contra `https://api.elevenlabs.io/v1/...` (prevenção contra path traversal / SSRF).
- Uploads de áudio para clonagem devem validar MIME/extensão, contagem máxima de arquivos (ex.: 1–10 arquivos) e tamanho máximo (ex.: 25 MB total, 10 MB por arquivo) antes de repassar à ElevenLabs.

---

## 3. Arquitetura, Fluxo & Decisões de Design

### 3.1 Diagrama de Arquitetura e Fluxo

```mermaid
flowchart LR
  subgraph Client["Frontend (React + Tailwind)"]
    SP["/configuracoes\nElevenLabsSettingsCard"]
    VP["VoicePickerSelect\n(minimal | studio)"]
    VC["VoiceCloneDialog\n(Upload + MediaRecorder)"]
    VS["VoiceSettingsPanel\n(v4 vs v2/v3)"]
    VD["VoiceDesign & Library\n(Fase 5 Modular)"]
    AV["/avatares\nAvatarCreateForm"]
    TS["/evento/:slug/estudio\nThemeStudio (Aba Voz)"]
  end

  subgraph Server["Backend (Express + Node 24)"]
    SR["routes/settings.ts\n/api/settings/integrations"]
    EVR["routes/elevenlabsVoices.ts\n/api/settings/elevenlabs/*"]
    TTSR["routes.ts\nPOST /api/tts/announce"]
    EC["elevenlabsClient.ts\n(REST v1 + fetchImpl)"]
    TTS["elevenlabsTts.ts\n(Synthesize + voice_settings)"]
    ST["storage/settingsStore.ts\ndata/integration-settings.json"]
  end

  subgraph Eleven["ElevenLabs API v1"]
    E1["GET /v1/voices"]
    E2["GET /v1/user/subscription"]
    E3["POST /v1/voices/add\nDELETE /v1/voices/:id"]
    E4["POST /v1/text-to-voice/design\nGET /v1/shared-voices"]
    E5["POST /v1/text-to-speech/:id"]
  end

  SP --> VP & VC & VS & VD
  AV --> VP
  TS --> VP
  VP & VC & VD --> EVR
  SP & VS --> SR
  EVR --> ST & EC
  SR --> ST & TTS
  TTSR --> ST & TTS
  EC --> E1 & E2 & E3 & E4
  TTS --> E5
```

### 3.2 Decisões de Design Recomendadas

| Tema | Decisão Recomendada | Justificativa |
|---|---|---|
| **HTTP Client ElevenLabs** | `fetch` nativo + `FormData`/`Blob` nativos do Node 24 com `fetchImpl` injetável em `server/elevenlabsClient.ts` | Mantém consistência com `server/elevenlabsTts.ts`, zero dependências novas no `esbuild`, testes 100% determinísticos sem rede. *(Se o usuário preferir SDK oficial, usar exclusivamente `@elevenlabs/elevenlabs-js` — nunca `elevenlabs` legado.)* |
| **Upload `multipart/form-data`** | Middleware escopado na rota de clone: `express.raw({ type: "multipart/form-data", limit: "25mb" })` + parsing nativo via `new Response(req.body, { headers: { "content-type": ct } }).formData()` | Evita aumentar o limite global de `express.json({ limit: "8mb" })`, evita instalar `multer`, suporta múltiplos arquivos + campos de texto nativamente no Node 24. |
| **Prefixo de Rotas** | `/api/settings/elevenlabs/*` | Aproveita automaticamente o filtro `isSensitivePath = path.startsWith("/api/settings")` em `server/index.ts`, impedindo log de listas grandes, `audio_base_64` ou metadados de assinatura. |
| **Cache de Vozes no Frontend** | Hook compartilhado `useElevenLabsVoices()` com `@tanstack/react-query` (`staleTime: 60_000`, `retry: false`) | Evita chamadas duplicadas entre `/configuracoes`, `/avatares` e `/evento/:slug/estudio`, permitindo invalidação instantânea após clonar, importar ou excluir uma voz. |
| **Preview de Áudio** | Reprodução direta de `preview_url` em `HTMLAudioElement` gerenciado (1 player ativo por vez, `stop` ao desmontar/trocar) | **Zero gasto de créditos** na conta ElevenLabs; quando `preview_url` for nulo, exibe botão discreto "Gerar teste curto (usa créditos)" usando `POST /api/settings/integrations/test-elevenlabs` com `customVoiceId`. |
| **Ajustes `voice_settings`** | Campo opcional `elevenlabsVoiceSettings` em `FileSettingsStore` (`enabled: boolean` + sliders) + função `buildVoiceSettingsForModel(modelId, mode, override?)` | Preserva os 5 presets expressivos atuais (`festive`, `message`, `angry`, `affectionate`, `mocking`) quando desativado, **e corrige o bug atual** garantindo que `eleven_v4` / `eleven_v4_turbo` enviem **apenas** `stability` e `similarity_boost`. |

### 3.3 Perguntas Rápidas de Alinhamento (Confirmar no Início da Nova Sessão)
1. **Escopo da entrega inicial:** deseja executar todas as fases de uma vez (incluindo **Fase 5A: Voice Design** e **Fase 5B: Voice Library Pública**) ou priorizar primeiro **Fases 1 a 4** (Sincronizar + Preview + Assinatura/Créditos + Clonar por Arquivo/Microfone + Excluir + Ajustes Finos + Seletores em `/configuracoes`, `/avatares` e Estúdio)?
2. **SDK vs `fetch` nativo:** confirma manter `fetch` + `FormData` nativos do Node 24 (zero dependências novas, padrão atual de `server/elevenlabsTts.ts`) ou prefere adicionar `@elevenlabs/elevenlabs-js`?
3. **Ajustes finos (`voice_settings`):** prefere um único ajuste global opcional em `/configuracoes` (com presets rápidos da documentação: *Locução/Notícias*, *Conversacional*, *Expressivo/Sorteio*, *Padrão Automático por Modo*) ou configuração separada para Voz Principal vs Voz Secreta? *(O plano abaixo modela o ajuste global com presets e override limpo, facilmente extensível.)*

---

## 4. Plano por Fases / Etapas Ordenadas

### Fase 1 — Backend Core: Cliente ElevenLabs v1, `voice_settings` Compatível com v4 e Persistência

#### Arquivos `[NEW]`
1. **`server/elevenlabsClient.ts`** (~280–340 linhas)
   - Constantes e validações de segurança:
     - `ELEVENLABS_API_V1 = "https://api.elevenlabs.io/v1"`
     - `SAFE_VOICE_ID_PATTERN = /^[A-Za-z0-9_.-]{8,64}$/`
     - `SAFE_PUBLIC_OWNER_ID_PATTERN = /^[A-Za-z0-9_.-]{8,128}$/` *(atenção: `public_owner_id` na ElevenLabs é frequentemente hash hex de 64 caracteres)*
     - `CLONE_TIMEOUT_MS = 45_000`, `DEFAULT_TIMEOUT_MS = 15_000`
   - Tipos públicos normalizados (sem vazar campos brutos desnecessários):
     - `ElevenLabsVoiceSummary`: `{ voiceId, name, category, description, previewUrl, labels: Record<string, string>, languages: string[], isCustom: boolean, settings?: { stability?: number; similarityBoost?: number; style?: number; speed?: number; useSpeakerBoost?: boolean } }`
     - `ElevenLabsSubscriptionSummary`: `{ tier, status, characterCount, characterLimit, remainingCharacters, usagePercent, nextResetAt?: string, voiceLimit, canUseInstantVoiceCloning, canUseProfessionalVoiceCloning, isFreeTier, canUseVoiceLibraryApi }`
     - `ElevenLabsClientError`: `{ ok: false; status: number; code: string; message: string; upstreamStatus?: number; upstreamDetailCode?: string }`
   - Mapeador central `mapElevenLabsError(status, bodyJson)` que traduz com segurança (sem expor segredos/stack):
     - `401` → `status: 401`, `code: "ELEVENLABS_UNAUTHORIZED"`, `"Chave API ElevenLabs inválida ou expirada."`
     - `402` → `status: 402`, `code: "ELEVENLABS_PLAN_REQUIRED"`, `"Seu plano atual da ElevenLabs não inclui este recurso ou os créditos foram esgotados."` *(detectando `paid_plan_required` / `quota_exceeded` no `detail.status`)*
     - `403` → `status: 403`, `code: "ELEVENLABS_FORBIDDEN"`, `"Permissão insuficiente na chave API (verifique os escopos da API Key na ElevenLabs)."`
     - `404` → `status: 404`, `code: "ELEVENLABS_NOT_FOUND"`, `"Voz não encontrada na conta ElevenLabs."`
     - `422` → `status: 422`, `code: "ELEVENLABS_INVALID_PARAMS"`, `"Parâmetros ou arquivo de áudio rejeitados pela ElevenLabs."`
     - `429` → `status: 429`, `code: "ELEVENLABS_RATE_LIMIT"`, `"Limite de requisições da ElevenLabs atingido. Aguarde alguns segundos."`
     - `5xx` / timeout / rede → `status: 502`, `code: "ELEVENLABS_UPSTREAM_ERROR"`.
   - Funções puras com `fetchImpl?: typeof fetch` e `signal?: AbortSignal`:
     - `listElevenLabsVoices(apiKey, opts)` → `GET /v1/voices` (ordena: custom/cloned primeiro, depois premade alfabético).
     - `getElevenLabsSubscription(apiKey, opts)` → `GET /v1/user/subscription`.
     - `createInstantVoiceClone(apiKey, input: { name, description?, removeBackgroundNoise?, labels?, files: Array<{ name, type, buffer }> }, opts)` → `POST /v1/voices/add` usando `FormData` + `Blob` nativos.
     - `deleteElevenLabsVoice(apiKey, voiceId, opts)` → valida `SAFE_VOICE_ID_PATTERN` + `DELETE /v1/voices/${voiceId}`.
     - *(Fase 5)* `designElevenLabsVoicePreviews(apiKey, input, opts)` → `POST /v1/text-to-voice/design`.
     - *(Fase 5)* `saveDesignedElevenLabsVoice(apiKey, input, opts)` → `POST /v1/text-to-voice`.
     - *(Fase 5)* `searchSharedElevenLabsVoices(apiKey, query, opts)` → `GET /v1/shared-voices`.
     - *(Fase 5)* `importSharedElevenLabsVoice(apiKey, input: { publicUserId, voiceId, newName }, opts)` → valida ambos IDs + `POST /v1/voices/add/${publicUserId}/${voiceId}`.

2. **`server/elevenlabsClient.test.ts`** (~220 linhas)
   - Testes unitários cobrindo: listagem/normalização de vozes, assinatura Free vs Paid (`canUseInstantVoiceCloning`, `remainingCharacters`), envio `multipart/form-data` no Instant Voice Clone com múltiplos arquivos, bloqueio de path injection em `deleteElevenLabsVoice` e `importSharedElevenLabsVoice`, e mapeamento de `401`, `402`, `403`, `422`, `429` sem vazamento da `apiKey`.

#### Arquivos `[MODIFY]`
3. **`server/elevenlabsTts.ts`** (atualmente 407 linhas → ~455 linhas, bem abaixo do teto 800)
   - Exportar tipo e schema `ElevenLabsVoiceSettingsOverride`:
     ```ts
     export interface ElevenLabsVoiceSettingsOverride {
       enabled: boolean;
       stability: number;        // 0.0 - 1.0
       similarityBoost: number;  // 0.0 - 1.0
       style?: number;           // 0.0 - 1.0 (apenas v2/v3)
       speed?: number;           // 0.25 - 4.0 (apenas v2/v3)
       useSpeakerBoost?: boolean; // apenas v2/v3
     }
     ```
   - Criar helper puro `buildVoiceSettingsForModel(modelId: string, mode: TtsSpeechMode, override?: ElevenLabsVoiceSettingsOverride)`:
     - Se `IS_V4_MODEL_PATTERN.test(modelId)` (`eleven_v4`, `eleven_v4_turbo`): retorna **exclusivamente** `{ stability, similarity_boost }` (corrigindo o bug atual que envia `style`, `speed` e `use_speaker_boost` no v4!).
     - Caso contrário (`eleven_flash_v2_5`, `eleven_multilingual_v2`, `eleven_v3`): retorna `{ stability, similarity_boost, style, speed, use_speaker_boost }`.
   - Aceitar `voiceSettings?: ElevenLabsVoiceSettingsOverride` em `SynthesizeOptions`.
   - Preservar `upstreamStatus` e extrair mensagem amigável para `401`/`402`/`422`/`429` sem vazar a chave.

4. **`server/storage/settingsStore.ts`** (atualmente 262 linhas → ~330 linhas)
   - Adicionar `ElevenLabsVoiceSettingsSchema` (Zod com ranges oficiais: `stability: 0..1`, `similarityBoost: 0..1`, `style: 0..1`, `speed: 0.25..4.0`, `useSpeakerBoost: boolean`, `enabled: boolean`) a `PersistedIntegrationSettingsSchema`.
   - Adicionar `elevenlabsVoiceSettings?: ElevenLabsVoiceSettingsOverride | null` em `IntegrationSettingsPatch`.
   - Expor `voiceSettings: ElevenLabsVoiceSettingsOverride` em `IntegrationPublicStatus["elevenlabs"]` (com default `{ enabled: false, stability: 0.5, similarityBoost: 0.75, style: 0.0, speed: 1.0, useSpeakerBoost: true }`) e método `getVoiceSettings(): ElevenLabsVoiceSettingsOverride | undefined` na interface `ISettingsStore`.

5. **`server/routes.ts`** (atualmente 167 linhas → ~185 linhas)
   - Corrigir linha 126 em `POST /api/tts/announce`: usar `settingsStore.getEffectiveEnv(options.ttsEnv ?? process.env)` (alinhado com `routes/settings.ts`) e repassar `voiceSettings: settingsStore.getVoiceSettings()`.
   - Registrar `registerElevenLabsVoiceRoutes(app, settingsStore, { fetchImpl: options.elevenlabsFetch ?? options.ttsFetch, ttsEnv: options.ttsEnv })` (adicionar `elevenlabsFetch?: typeof fetch` opcional em `RegisterRoutesOptions`).

6. **`server/routes/settings.ts`** (atualmente 298 linhas → ~330 linhas)
   - Aceitar `elevenlabsVoiceSettings` em `UpdateIntegrationsBodySchema`.
   - Permitir `customVoiceId?: string` opcional em `POST /api/settings/integrations/test-elevenlabs` (para testar qualquer voz escolhida antes mesmo de salvar) e passar `voiceSettings: settingsStore.getVoiceSettings()`.

---

### Fase 2 — Rotas Express de Gerenciamento de Vozes + Parsing `multipart/form-data`

#### Arquivos `[NEW]`
1. **`server/routes/elevenlabsVoices.ts`** (~280–350 linhas)
   - Helper `requireApiKey(settingsStore, baseEnv, res, requestId)` que resolve a chave efetiva e retorna `400 ELEVENLABS_NOT_CONFIGURED` se ausente.
   - Helper `parseMultipartCloneRequest(req)` usando `express.raw({ type: "multipart/form-data", limit: "25mb" })` + `new Response(req.body, { headers: { "content-type": req.headers["content-type"] } }).formData()`:
     - Valida `name` (2–80 chars), `description` (0–500 chars), `removeBackgroundNoise` (`boolean`).
     - Valida `files`: 1 a 10 arquivos, cada arquivo `> 0` bytes e `≤ 10 MB`, total `≤ 25 MB`, MIME/extensão permitidos (`audio/mpeg`, `audio/mp3`, `audio/wav`, `audio/x-wav`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/webm`, `audio/ogg`, `video/webm` quando gravado pelo browser sem faixa de vídeo, ou extensão `.mp3`/`.wav`/`.m4a`/`.webm`/`.ogg`).
   - **Contratos de API (todas sob `/api/settings/elevenlabs/*`):**

| Método & Rota | Entrada | Resposta `200`/`201` | Erros Esperados |
|---|---|---|---|
| `GET /api/settings/elevenlabs/voices` | — | `{ ok: true, voices: ElevenLabsVoiceSummary[], fetchedAt: string }` | `400` (sem key), `401`, `429`, `502` |
| `GET /api/settings/elevenlabs/subscription` | — | `{ ok: true, subscription: ElevenLabsSubscriptionSummary }` | `400`, `401`, `429`, `502` |
| `POST /api/settings/elevenlabs/voices/clone` | `multipart/form-data` (`name`, `description?`, `removeBackgroundNoise?`, `files[]`) | `201 { ok: true, voiceId: string, requiresVerification?: boolean }` | `400` (payload/arquivo inválido), `401`, `402`/`403` (plano), `413` (>25MB), `422`, `429`, `502` |
| `DELETE /api/settings/elevenlabs/voices/:voiceId` | param `voiceId` (`SAFE_VOICE_ID_PATTERN`) | `{ ok: true, deleted: true, voiceId: string, clearedSlots: ("default" \| "secret")[] }` | `400` (ID inválido), `401`, `404`, `422`, `502` |
| *(Fase 5A)* `POST /api/settings/elevenlabs/voices/design/preview` | JSON `{ voiceDescription, sampleText?, autoGenerateText?, modelId? }` | `{ ok: true, previews: Array<{ generatedVoiceId, audioBase64, mediaType, durationSecs }>, text }` | `400`, `401`, `402`, `422`, `429`, `502` |
| *(Fase 5A)* `POST /api/settings/elevenlabs/voices/design/save` | JSON `{ voiceName, voiceDescription, generatedVoiceId }` | `201 { ok: true, voice: ElevenLabsVoiceSummary }` | `400`, `401`, `402`, `422`, `502` |
| *(Fase 5B)* `GET /api/settings/elevenlabs/shared-voices` | Query `?language=pt&search=&gender=&pageSize=24&page=0` | `{ ok: true, voices: SharedVoiceSummary[], hasMore: boolean }` | `400`, `401`, `429`, `502` |
| *(Fase 5B)* `POST /api/settings/elevenlabs/shared-voices/import` | JSON `{ publicUserId, voiceId, newName }` | `201 { ok: true, voiceId: string }` | `400`, `401`, `402`, `422`, `502` |

   - Comportamento especial no `DELETE /api/settings/elevenlabs/voices/:voiceId`: se `voiceId` estiver salvo como override em `elevenlabsVoiceId` ou `elevenlabsSecretVoiceId` no `settingsStore`, limpa automaticamente o override correspondente (`null`) e informa em `clearedSlots`.

2. **`server/routes/elevenlabsVoices.test.ts`** (~260 linhas)
   - Testes de integração reais com `express()` + `http.createServer` em porta efêmera (`127.0.0.1:0`) e `elevenlabsFetch` mockado:
     - `GET /voices` sem chave retorna `400`; com chave retorna lista normalizada e nunca vaza `ELEVENLABS_API_KEY`.
     - `GET /subscription` retorna saldo e flags `isFreeTier` / `canUseInstantVoiceCloning`.
     - `POST /voices/clone` com `FormData` contendo 2 arquivos (`.mp3` + `.webm`) envia multipart correto ao upstream e retorna `201 { voiceId }`.
     - `POST /voices/clone` rejeita arquivo de extensão inválida (`.exe`/`.txt`), 0 arquivos ou payload vazio (`400`), e mapeia `402` de plano gratuito.
     - `DELETE /voices/:voiceId` rejeita ID malformado (`400`) e limpa automaticamente `elevenlabsVoiceId` no `settingsStore` quando a voz ativa é excluída.

---

### Fase 3 — Frontend Core: API Client, Hook Compartilhado, Player de Preview e Seletor Reutilizável

#### Arquivos `[NEW]`
1. **`client/src/lib/elevenlabsApi.ts`** (~200–250 linhas)
   - Tipos TypeScript espelhando os contratos da Fase 2 (`ElevenLabsVoiceSummary`, `ElevenLabsSubscriptionSummary`, `ElevenLabsVoiceSettingsOverride`, etc.).
   - Funções de fetch:
     - `listElevenLabsVoices()`
     - `getElevenLabsSubscription()`
     - `cloneElevenLabsVoice(formData: FormData)`
     - `deleteElevenLabsVoice(voiceId: string)`
     - *(Fase 5)* `designVoicePreviews(...)`, `saveDesignedVoice(...)`, `searchSharedVoices(...)`, `importSharedVoice(...)`.
   - Presets prontos de `voice_settings` baseados em `.agents/skills/text-to-speech/references/voice-settings.md`:
     - *Automático por modo do sorteio* (`enabled: false`)
     - *Locução / Institucional* (`stability: 0.8, similarityBoost: 0.6`)
     - *Conversacional / Natural* (`stability: 0.4, similarityBoost: 0.75`)
     - *Sorteio Expressivo / Drama* (`stability: 0.3, similarityBoost: 0.8`)

2. **`client/src/hooks/useElevenLabsVoices.ts`** (~120 linhas)
   - Usa `@tanstack/react-query` com keys `["elevenlabs", "voices"]` e `["elevenlabs", "subscription"]`.
   - Expõe `{ voices, subscription, isLoading, isFetching, error, refetchAll, invalidateVoices }`.
   - Inclui hook auxiliar `useAudioPreviewPlayer()` (~60 linhas no mesmo arquivo ou separado) que controla um único `HTMLAudioElement`:
     - `playingId: string | null`
     - `playUrl(id: string, url: string)` (para áudio anterior, inicia novo, limpa listener no unmount)
     - `playBlob(id: string, blob: Blob)` (cria e revoga `ObjectURL` com segurança)
     - `stop()`.

3. **`client/src/components/voice/VoicePickerSelect.tsx`** (~220–260 linhas)
   - Componente reutilizável em `/configuracoes`, `/avatares` e `/evento/:slug/estudio`.
   - Props:
     ```ts
     interface VoicePickerSelectProps {
       label: string;
       value: string;
       onChange: (voiceId: string) => void;
       voices: ElevenLabsVoiceSummary[];
       loading?: boolean;
       emptyLabel?: string;           // ex: "Usar voz padrão do sistema"
       allowManualFallback?: boolean; // toggle "Digitar ID manual"
       variant?: "minimal" | "studio";
       testId?: string;
       onSyncClick?: () => void;
       disabled?: boolean;
     }
     ```
   - Recursos:
     - `<select>` agrupado com `<optgroup>` (*Minhas Vozes / Clonadas*, *Vozes Pré-prontas (Premade)*, *Biblioteca / Outras*) exibindo nome + idioma/categoria.
     - Botão **Ouvir Preview** ao lado do select (toca `previewUrl` sem gastar créditos; desabilitado/oculto com tooltip claro se a voz selecionada não tiver `previewUrl`).
     - Aviso inline discreto caso a voz selecionada não esteja na lista (ex.: ID manual salvo anteriormente) ou caso o usuário esteja em plano gratuito usando voz de categoria `high_quality`/`library`.
     - Toggle compacto **"ID manual"** para colar qualquer `Voice ID` diretamente.

#### Arquivos `[MODIFY]`
4. **`client/src/lib/settingsApi.ts`** (atualmente 133 linhas → ~165 linhas)
   - Adicionar `voiceSettings: ElevenLabsVoiceSettingsOverride` em `ElevenLabsStatus` e `elevenlabsVoiceSettings?: ElevenLabsVoiceSettingsOverride | null` em `UpdateIntegrationsPatch`.
   - Atualizar `testElevenLabsVoice(voiceSlot, customVoiceId?)` para aceitar `customVoiceId` opcional.

5. **`client/src/lib/speechService.ts`** (atualmente 672 linhas → ~676 linhas — edição cirúrgica!)
   - **Correção de bug existente (linha 460):** incluir `customVoiceId` na chave do cache `messageAudioCache`:
     ```ts
     const cacheKey = `${voice}:${options.customVoiceId ?? ""}:${mode}:${trimmed}`;
     ```
   - Exportar `clearMessageAudioCache()` para limpar cache quando o usuário altera modelo ou `voice_settings` em `/configuracoes`.

---

### Fase 4 — Interface Completa em `/configuracoes` + Integração em `/avatares` e Estúdio

#### Arquivos `[NEW]` (todos seguindo o tema minimalista `bg-white border-slate-200/90 rounded-2xl`, sem `clay-*`)
1. **`client/src/components/settings/ElevenLabsSubscriptionBanner.tsx`** (~130 linhas)
   - Exibe plano (`Free`, `Starter`, `Creator`, `Pro`, etc.), barra de uso de caracteres (`characterCount / characterLimit` + restantes + data de renovação) e badges de capacidade:
     - Clonagem Instantânea: *Disponível* vs *Requer plano pago*
     - Voice Library via API: *Disponível* vs *Requer plano pago (plano Free usa apenas vozes Premade)*
   - Botão **Sincronizar Vozes e Saldo**.

2. **`client/src/components/settings/ElevenLabsVoiceList.tsx`** (~230 linhas)
   - Lista compacta/filtrável das vozes sincronizadas da conta (filtro por busca de texto e categoria: *Todas*, *Clonadas/Criadas*, *Premade*).
   - Cada item exibe: nome, categoria badge, labels de idioma/sotaque, `voiceId` truncado com botão copiar, botão **▶ Preview (grátis)**, atalhos **"Definir Principal"** / **"Definir Secreta"**, e botão **Excluir** (apenas para `voice.isCustom === true`, com `AlertDialog` de confirmação).

3. **`client/src/components/settings/ElevenLabsVoiceCloneModal.tsx`** (~320–360 linhas)
   - Modal (`@radix-ui/react-dialog`) com tema minimalista para **Instant Voice Clone**:
     - Campos: Nome da voz (obrigatório), Descrição (opcional), checkbox **"Remover ruído de fundo"** (`remove_background_noise`, marcado por padrão para gravações de microfone).
     - **Aba/Bloco 1 — Enviar arquivos de áudio:** dropzone/input `multiple` aceitando `.mp3, .wav, .m4a, .webm, .ogg`, lista de amostras adicionadas com tamanho, preview local (`URL.createObjectURL`) e botão remover.
     - **Aba/Bloco 2 — Gravar pelo microfone (`MediaRecorder`):**
       - Detecta suporte e escolhe MIME compatível via `MediaRecorder.isTypeSupported` (`audio/webm;codecs=opus` → `audio/webm` → `audio/mp4` → `audio/ogg`).
       - Mostra texto sugerido em português (30–60s) para o usuário ler em tom natural, cronômetro de gravação, indicador visual de gravação ativa, parar + ouvir gravação + adicionar à lista de amostras (permitindo gravar múltiplas tomadas).
       - Libera `MediaStream.getTracks().forEach(t => t.stop())` ao encerrar ou fechar modal.
     - Se `subscription?.canUseInstantVoiceCloning === false`, exibe banner de aviso explicando o requisito de plano pago antes mesmo do envio.
     - Ao concluir com `201`: invalida cache de vozes, opcionalmente oferece selecionar imediatamente como Voz Principal ou Secreta, e fecha o modal.

4. **`client/src/components/settings/ElevenLabsVoiceSettingsPanel.tsx`** (~200 linhas)
   - Seção expansível (accordion/toggle) de **Ajustes Finos de Voz (`voice_settings`)**:
     - Switch **"Usar ajustes manuais (sobrescrever presets automáticos dos modos do sorteio)"**.
     - Presets rápidos (*Locução Institucional*, *Conversacional*, *Expressivo / Sorteio*).
     - Sliders com valor numérico:
       - Sempre visíveis: **Estabilidade** (`0.00–1.00`) e **Similaridade** (`0.00–1.00`).
       - Condicionais ao modelo selecionado (`!modelId.startsWith("eleven_v4")`): **Estilo** (`0.00–1.00`), **Velocidade** (`0.70–1.20` com indicação de faixa suportada) e toggle **Speaker Boost**.
     - Quando `modelId` for `eleven_v4` ou `eleven_v4_turbo`, exibe nota informativa fiel a `references/voice-settings.md`: *"No Eleven v4, apenas Estabilidade e Similaridade são aplicados; controle ritmo e emoção por pontuação e tags como `[excited]` / `[warm]`."*
     - Quando `modelId` for `eleven_flash_v2_5`, exibe nota breve: *"Modelos Flash priorizam baixa latência e podem ignorar ajustes finos de estilo."*

#### Arquivos `[MODIFY]`
5. **`client/src/components/settings/ElevenLabsSettingsCard.tsx`** (atualmente 250 linhas → manter entre 260–340 linhas delegando aos subcomponentes acima)
   - Integrar `useElevenLabsVoices(status.apiKeyConfigured)`.
   - Renderizar `ElevenLabsSubscriptionBanner` quando `apiKeyConfigured === true`.
   - Substituir os dois `<input>` manuais de `Voice ID Principal` e `Voice ID Secreta` por `VoicePickerSelect` (`variant="minimal"`, `allowManualFallback={true}`).
   - Adicionar botões **"Clonar Nova Voz"** (abre `ElevenLabsVoiceCloneModal`), **"Gerenciar Vozes da Conta"** (expande `ElevenLabsVoiceList`) e `ElevenLabsVoiceSettingsPanel`.
   - Chamar `clearMessageAudioCache()` após salvar alterações de voz/modelo/`voice_settings`.
   - Re-sincronizar vozes automaticamente após salvar uma nova `ELEVENLABS_API_KEY`.

6. **`client/src/components/avatars/AvatarCreateForm.tsx`** (edição cirúrgica ~20 linhas; arquivo permanece ~645 linhas)
   - Carregar `useElevenLabsVoices()` no componente.
   - Substituir o `<input>` de `Voice ID ElevenLabs (Opcional)` (linhas 363–374) por `<VoicePickerSelect variant="minimal" allowManualFallback emptyLabel="Usar voz padrão / base" ... />`.

7. **`client/src/pages/ThemeStudio.tsx`** (edição cirúrgica ~20 linhas; não aumentar complexidade do arquivo)
   - Carregar `useElevenLabsVoices()` apenas quando `tab === "voice"` (lazy enabled para não disparar request desnecessário nas outras abas).
   - Substituir o `<input>` de `ElevenLabs Voice ID customizado (opcional)` (linhas 1181–1199) por `<VoicePickerSelect variant="studio" allowManualFallback emptyLabel="Usar voz padrão configurada" ... />`.

---

### Fase 5 — Blocos Modulares / Opcionais (Voice Design & Voice Library Pública)

> *Esta fase é completamente desacoplada das Fases 1–4 e pode ser implementada na mesma sessão ou em uma etapa subsequente conforme confirmação da Seção 3.3.*

#### Fase 5A — Criar Voz por Descrição de Texto (Voice Design)
- **Backend:**
  - `server/elevenlabsClient.ts`: funções `designElevenLabsVoicePreviews` (`POST /v1/text-to-voice/design`) e `saveDesignedElevenLabsVoice` (`POST /v1/text-to-voice`).
  - `server/routes/elevenlabsVoices.ts`: rotas `POST /api/settings/elevenlabs/voices/design/preview` e `POST /api/settings/elevenlabs/voices/design/save` com validação Zod (`voiceDescription` 20–1000 chars, `sampleText` 100–1000 chars quando informado).
- **Frontend `[NEW]`:**
  - **`client/src/components/settings/ElevenLabsVoiceDesignModal.tsx`** (~260 linhas):
    - Formulário de descrição da voz (ex.: *"Voz masculina brasileira animada de apresentador de eventos corporativos, timbre acolhedor e clara articulação"*) + texto de amostra opcional (mín. 100 caracteres, com sugestão pt-BR pronta).
    - Exibe as 3 prévias retornadas (decodificando `audioBase64` em `Blob` temporário para player local sem re-chamada à API).
    - Botão **"Salvar esta voz na minha conta"** (informando nome final) → salva via `/design/save` e invalida lista de vozes.

#### Fase 5B — Explorar e Importar da Voice Library Pública
- **Backend:**
  - `server/elevenlabsClient.ts`: `searchSharedElevenLabsVoices` (`GET /v1/shared-voices`) e `importSharedElevenLabsVoice` (`POST /v1/voices/add/{public_user_id}/{voice_id}`).
  - `server/routes/elevenlabsVoices.ts`: rotas `GET /api/settings/elevenlabs/shared-voices` e `POST /api/settings/elevenlabs/shared-voices/import`.
- **Frontend `[NEW]`:**
  - **`client/src/components/settings/ElevenLabsVoiceLibraryModal.tsx`** (~260 linhas):
    - Banner de alerta no topo quando `subscription?.isFreeTier === true`: *"Atenção: planos gratuitos da ElevenLabs não permitem sintetizar vozes da Voice Library via API (retorna erro 402). Para contas Free, utilize vozes Premade ou faça upgrade de plano."*
    - Filtros: idioma (padrão `pt` — Português), busca por termo, gênero e categoria.
    - Cards com botão **▶ Preview (grátis)** e botão **Importar para minha conta** (nome editável) → atualiza lista local imediatamente.

---

## 5. Estratégia de Testes Automatizados e Verificação

### 5.1 Suíte Automatizada (Executar após cada fase)

```powershell
# 1. Testes unitários ElevenLabs TTS (inclui nova regra estrita de voice_settings para eleven_v4 vs v2/v3)
node --test --import tsx server/elevenlabsTts.test.ts

# 2. Testes unitários do cliente REST v1 (voices, subscription, clone multipart, delete, erros 401/402/422/429)
node --test --import tsx server/elevenlabsClient.test.ts

# 3. Testes de integração das novas rotas /api/settings/elevenlabs/*
node --test --import tsx server/routes/elevenlabsVoices.test.ts

# 4. Testes existentes de settings, TTS announce e plataforma (regressão)
node --test --import tsx server/routes/settings.test.ts
node --test --import tsx server/routes.test.ts
node --test --import tsx server/platform.test.ts

# 5. Tipagem TypeScript e build completo (client Vite + server esbuild)
npm run check
npm run build
```

### 5.2 Casos de Teste Obrigatórios (Novos)
- **`server/elevenlabsTts.test.ts`:**
  - `eleven_v4` / `eleven_v4_turbo` **NUNCA** enviam `style`, `speed` ou `use_speaker_boost` no payload JSON (nem no preset automático nem com override manual).
  - `eleven_flash_v2_5` e `eleven_multilingual_v2` enviam `stability`, `similarity_boost`, `style`, `speed`, `use_speaker_boost` corretamente respeitando override quando `enabled: true`.
- **`server/routes/settings.test.ts`:**
  - Persistência atômica e validação Zod de `elevenlabsVoiceSettings` (rejeita `stability: 1.5` ou `speed: 10`).
  - `POST /api/settings/integrations/test-elevenlabs` aceita `customVoiceId` e aplica `voiceSettings` salvos.
- **`server/routes/elevenlabsVoices.test.ts`:**
  - Zero vazamento de `ELEVENLABS_API_KEY` em respostas de sucesso e erro (`401`, `402`, `502`).
  - Upload multipart com 1 e múltiplos arquivos de áudio (`.mp3` e `.webm`) + rejeição de MIME inválido e >25MB.
  - Validação contra path injection em `DELETE /voices/:voiceId` (ex.: `..%2Fadmin`) e `POST /shared-voices/import`.
  - Limpeza automática de `elevenlabsVoiceId` / `elevenlabsSecretVoiceId` quando a voz selecionada é excluída.

### 5.3 Checklist de Verificação Manual (Browser)
1. Abrir `/configuracoes` → confirmar visual **minimalista** (sem `clay-*`/`festive-*`), card de saldo/plano visível e lista de vozes sincronizada.
2. Clicar em **▶ Preview** em 2 vozes diferentes → confirmar que o primeiro áudio para ao iniciar o segundo e que o contador de caracteres da ElevenLabs não aumenta.
3. Selecionar `Voz Principal` e `Voz Secreta` via dropdown, ajustar `voice_settings`, alternar entre `eleven_v4` e `eleven_flash_v2_5` (verificando que `Estilo`/`Velocidade`/`Speaker Boost` somem no `eleven_v4`), salvar e clicar em **Testar Voz**.
4. Testar **Clonar Nova Voz**: enviar um `.mp3`/`.wav` e também gravar 10 segundos no microfone (`MediaRecorder`), ouvir a gravação local e verificar que o indicador de microfone do navegador desliga ao fechar o modal.
5. Abrir `/avatares` → confirmar `VoicePickerSelect` minimalista com preview funcionando ao criar/importar avatar.
6. Abrir `/evento/:slug/estudio` → aba *Voz, QR & Segurança* → trocar a voz no seletor, clicar em **▶ Testar Voz Agora** duas vezes com vozes diferentes para a mesma mensagem de abertura e confirmar que o áudio realmente muda (bug do cache corrigido).

---

## 6. Armadilhas Conhecidas (Pitfalls) Específicas deste Repositório

1. **Logger de `/api` em `server/index.ts` (linhas 55–59):**
   - `server/index.ts` faz `JSON.stringify(capturedJsonResponse)` em todas as rotas `/api/*` exceto `/api/settings` e `/api/ai/auth`.
   - **Mitigação:** montar todas as novas rotas sob `/api/settings/elevenlabs/*` para herdar a proteção automaticamente e jamais despejar listas grandes ou `audio_base_64` de Voice Design no console.
2. **Bug atual de `voice_settings` em `eleven_v4` (`server/elevenlabsTts.ts`, linha 348):**
   - O código atual envia `VOICE_SETTINGS_BY_MODE[mode]` inteiro (incluindo `style`, `speed`, `use_speaker_boost`) mesmo quando `modelId === "eleven_v4"`, violando `references/voice-settings.md`.
   - **Mitigação:** filtrar campos via `buildVoiceSettingsForModel()` na Fase 1 e cobrir com teste unitário.
3. **Bug de resolução de `effectiveEnv` em `server/routes.ts` (linha 126):**
   - `POST /api/tts/announce` usa `options.ttsEnv ?? settingsStore.getEffectiveEnv()` em vez de `settingsStore.getEffectiveEnv(options.ttsEnv ?? process.env)`.
   - **Mitigação:** alinhar com `routes/settings.ts` para que overrides salvos em `/configuracoes` funcionem de forma idêntica em produção e nos testes.
4. **Bug de cache de áudio em `client/src/lib/speechService.ts` (linha 460):**
   - `cacheKey = "${voice}:${mode}:${trimmed}"` omite `customVoiceId`. Ao trocar a voz no Estúdio e clicar em *Testar Voz Agora*, o áudio antigo seria reutilizado.
   - **Mitigação:** incluir `options.customVoiceId ?? ""` na chave de cache e exportar `clearMessageAudioCache()`.
5. **Limite global `express.json({ limit: "8mb" })` (`server/index.ts`, linha 20):**
   - Não aumentar o limite global de JSON; usar `express.raw({ type: "multipart/form-data", limit: "25mb" })` exclusivamente na rota `POST /api/settings/elevenlabs/voices/clone`.
6. **Regex de `public_owner_id` vs `voice_id`:**
   - `SAFE_ID_PATTERN` atual aceita `8..64` chars, o que é suficiente para `voice_id`, mas `public_owner_id` na Voice Library pode ter 64+ caracteres. Usar `SAFE_PUBLIC_OWNER_ID_PATTERN = /^[A-Za-z0-9_.-]{8,128}$/` separado e sempre aplicar `encodeURIComponent` após validação.
7. **Gravação via `MediaRecorder` no Windows (Chrome/Edge):**
   - Nem todo navegador suporta o mesmo MIME type; detectar via `MediaRecorder.isTypeSupported(...)` e atribuir extensão coerente ao `File` no `FormData` (ex.: `gravacao-1.webm` ou `gravacao-1.mp4`), pois a API `/v1/voices/add` da ElevenLabs usa extensão + MIME para decodificar o áudio. Sempre encerrar as tracks do microfone no `cleanup`.
8. **Permissões de arquivo no Windows (`settingsStore.ts`):**
   - Manter `await fs.chmod(filePath, 0o600).catch(() => undefined)` e escrita atômica via arquivo temporário + `fs.rename` (padrão já validado no Windows).
9. **Plano Free vs Voice Library / Vozes Aposentadas:**
   - Conforme `SKILL.md`: contas Free podem sintetizar vozes `premade`, mas falham com `402 (paid_plan_required)` em vozes da Voice Library e vozes legadas aposentadas (Rachel, Charlotte, Josh). Nunca hardcodar IDs de memória; sempre sincronizar de `GET /v1/voices` e exibir claramente o status do plano.
10. **Arquivos já grandes (`ThemeStudio.tsx` = 1395 linhas, `AvatarCreateForm.tsx` = 628 linhas):**
    - Não adicionar lógica de fetch, player de áudio ou filtros dentro desses arquivos; encapsular tudo em `VoicePickerSelect.tsx` e `useElevenLabsVoices.ts`, mantendo as alterações nesses dois arquivos em ~20 linhas cada.
11. **`preview_url` nulo ou indisponível:**
    - Algumas vozes clonadas/customizadas podem vir sem `preview_url`. Tratar `previewUrl: null` graciosamente desabilitando o botão de preview gratuito e oferecendo o teste via TTS curto (explicitando consumo de créditos).
