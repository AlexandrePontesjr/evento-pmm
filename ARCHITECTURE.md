# Architecture Decisions — `sorteio-pmm`

## Gerenciamento Avançado de Vozes ElevenLabs (Fases 1 a 4)

### 1. Cliente HTTP ElevenLabs (`fetch` nativo + `FormData`/`Blob`)
- **Escolha:** Manter `fetch` nativo, `FormData` e `Blob` do Node 24 em `server/elevenlabsClient.ts` com `fetchImpl?: typeof fetch` injetável, sem adicionar `@elevenlabs/elevenlabs-js` ou `multer`.
- **Por quê:** Consistência com `server/elevenlabsTts.ts` e `server/avatar/tripoClient.ts`, zero dependências novas no bundle `esbuild` (`dist/index.cjs`), e testes unitários/de integração 100% determinísticos sem rede.
- **Alternativa descartada:** Instalar `@elevenlabs/elevenlabs-js` (adicionaria peso ao bundle do servidor e abstrairia detalhes de mock necessários para os testes atuais). Se futuramente recursos como WebSockets em tempo real forem adotados, o cliente oficial `@elevenlabs/elevenlabs-js` pode ser avaliado.

### 2. Parsing de Upload `multipart/form-data` Escopado
- **Escolha:** Usar `express.raw({ type: "multipart/form-data", limit: "25mb" })` exclusivamente na rota `POST /api/settings/elevenlabs/voices/clone`, com parsing nativo via `new Response(new Uint8Array(req.body), { headers }).formData()`.
- **Por quê:** Mantém o limite global de `express.json({ limit: "8mb" })` protegido em `server/index.ts`, evita instalar `multer` e permite validar MIME, extensão, contagem (1–10 arquivos) e tamanho (10 MB/arquivo, 25 MB total) antes de enviar à ElevenLabs.

### 3. Prefixo de Rotas Sensíveis (`/api/settings/elevenlabs/*`)
- **Escolha:** Montar todas as rotas de gerenciamento de vozes em `server/routes/elevenlabsVoices.ts` sob `/api/settings/elevenlabs/*`.
- **Por quê:** Herda automaticamente a proteção `isSensitivePath` em `server/index.ts` (impedindo serialização e log de respostas da API no console), além de reutilizar `FileSettingsStore` (`data/integration-settings.json` com `chmod 0o600`).
- **Segurança:** Todos os `voiceId` passam por validação estrita (`SAFE_VOICE_ID_PATTERN`) antes de compor URLs para `https://api.elevenlabs.io/v1/...`, e erros upstream são normalizados sem expor `ELEVENLABS_API_KEY` ou corpos brutos.

### 4. Compatibilidade de `voice_settings` por Modelo (`eleven_v4` vs `v2/v3`)
- **Escolha:** Extrair `buildVoiceSettingsForModel(modelId, mode, override?)` em `server/elevenlabsTts.ts` e armazenar `elevenlabsVoiceSettings` opcional/global em `FileSettingsStore` com presets rápidos na UI (`ElevenLabsVoiceSettingsPanel`).
- **Por quê:** Corrige o defeito anterior que enviava `style`, `speed` e `use_speaker_boost` para modelos `eleven_v4` / `eleven_v4_turbo` (conforme `.agents/skills/text-to-speech/references/voice-settings.md`, modelos v4 aceitam apenas `stability` e `similarity_boost`). Quando `enabled: false`, os 5 presets expressivos por modo do sorteio continuam ativos.
- **Alternativa descartada:** Configuração separada de `voice_settings` por slot (`default` vs `secret`). A modelagem global mantém a UI enxuta e cobre os casos principais; pode ser estendida por slot futuramente se necessário.

### 5. Cache Compartilhado de Vozes e Preview Sem Gasto de Créditos
- **Escolha:** Hook `useElevenLabsVoices` (`@tanstack/react-query`, `staleTime: 60_000`) + `useAudioPreviewPlayer` reproduzindo `previewUrl` diretamente via `HTMLAudioElement`, além de incluir `customVoiceId` na chave de `messageAudioCache` em `client/src/lib/speechService.ts`.
- **Por quê:** Evita requisições duplicadas entre `/configuracoes`, `/avatares` e `/evento/:slug/estudio`, permite invalidar instantaneamente após clonar ou excluir vozes, evita gasto de créditos durante audição de catálogo e corrige o cache que ignorava trocas de `customVoiceId`.
- **Componentização:** `VoicePickerSelect` suporta `variant="minimal" | "studio"` para preservar o tema minimalista de `/configuracoes` e `/avatares` e o tema do estúdio em `/evento/:slug/estudio`, mantendo edições mínimas em arquivos já extensos (`AvatarCreateForm.tsx`, `ThemeStudio.tsx`).

---

## Conexões Dinâmicas & Multi-Contas no Frontend (`/configuracoes`)

### 1. Armazenamento Multi-Contas (`server/storage/settingsSchema.ts` & `settingsStore.ts`)
- **Escolha:** Persistir arrays nomeados `tripoAccounts` e `elevenlabsAccounts` (até 20 contas cada), além de `activeTripoAccountId`, `activeElevenLabsAccountId`, `geminiApiKey` e `publicBaseUrl`, no mesmo `data/integration-settings.json` (`chmod 0o600`, fora do Git).
- **Precedência de resolução:** Conta ativa nomeada → override único legado (`tripoApiKey` / `elevenlabs*`) → variável de ambiente (`.env` / `process.env`) → padrão do sistema.
- **Vozes por conta (ElevenLabs):** Quando uma conta ElevenLabs está ativa, alterações de `voiceId`, `secretVoiceId`, `modelId` e `voiceSettings` são gravadas na própria conta em `elevenlabsAccounts`, preservando a configuração vocal de cada conta ao alternar entre elas em `/configuracoes`.
- **Segurança:** Nenhuma rota retorna `apiKey` crua (apenas `maskedKey` no formato `••••1234`); as novas rotas `/api/settings/accounts/*` herdam a supressão de logs `isSensitivePath` em `server/index.ts`; `publicBaseUrl` passa por validação estrita (`SafeHttpUrlSchema`: apenas `http:`/`https:`, sem credenciais embutidas na URL).

### 2. Container Único Enxuto (`Dockerfile` & `docker-compose.yml`)
- **Escolha:** Eliminar o microserviço Rust `ai-backend` e empacotar toda a aplicação em um único container `node:20-alpine` contendo apenas `dist/` (`index.cjs` com `express`/`ws`/`zod` bundleados via `esbuild` + assets estáticos do Vite), `openssl` (certificado HTTPS LAN) e `@elevenlabs/cli` (OAuth ElevenLabs), sem instalar `node_modules` da aplicação na imagem final.
- **Por quê:** Reduz o footprint total de ~1,80 GB (2 containers) para ~230 MB (1 container), elimina o tempo de compilação Rust e centraliza todas as integrações em API Keys / OAuth diretamente no backend Node.

---

## Autenticação ElevenLabs OAuth pelo Frontend (`/configuracoes`)

### 1. Gerenciador OAuth PKCE com Bridge IPv4 (`server/elevenlabsAuth.ts` e `server/routes/elevenlabsAuth.ts`)
- **Escolha:** Empacotar `@elevenlabs/cli` na imagem `app` (`Dockerfile`), expor `127.0.0.1:8484:8484` no `docker-compose.yml` e gerenciar `elevenlabs auth login --no-browser` por `/api/settings/elevenlabs/auth/*`, persistindo o keyring em `data/elevenlabs-cli` (`XDG_CONFIG_HOME`).
- **Bridge IPv4 → IPv6:** Em `node:20-alpine`, o `@elevenlabs/cli` escuta apenas em `[::1]:8484`, o que impede o redirecionamento IPv4 do Docker Desktop. Durante a sessão pendente, o servidor abre um proxy HTTP efêmero em `0.0.0.0:8484` que encaminha apenas `GET /callback` para `[::1]:8484` (com fallback manual por colagem da URL localhost validada contra SSRF).

### 2. Suporte Unificado `Bearer` + `xi-api-key` (`resolveEffectiveElevenLabsEnv`)
- **Escolha:** Estender `elevenlabsClient.ts` e `elevenlabsTts.ts` para aceitar tanto `xi-api-key` quanto `Authorization: Bearer <token>`, com precedência: conta/chave salva manualmente → sessão OAuth pelo navegador → `ELEVENLABS_API_KEY` do `.env` (e refresh automático via `elevenlabs user get` em resposta `401`).
- **Por quê:** Permite autenticar pela interface web sem copiar chaves manualmente, mantendo 100% de compatibilidade com múltiplas contas nomeadas via API Key.

---

## Cabine Avatar 2D (`/cabine`) — TV/Totem + Download por QR Code

### 1. Motor Gemini Direto via `fetch` (`server/photobooth/photoboothStylizer.ts` & `server/avatar/avatarStylizer.ts`)
- **Escolha:** Chamar a API REST `generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` via `fetch` nativo com `x-goog-api-key` (`gemini-3.1-flash-image` padrão ou `gemini-2.5-flash-image`) tanto na Cabine 2D quanto na prévia 2D em A-pose para Avatares 3D.
- **Por quê:** Garante baixa latência (4–10s) para fila em TV/totem, elimina a necessidade de container auxiliar em Rust e mantém o bundle CJS do servidor (`dist/index.cjs`) livre de acoplamento com SDK externo.

### 2. Privacidade e Persistência (`server/photobooth/photoboothStore.ts`)
- **Escolha:** A foto original da webcam ou upload permanece somente em memória durante a requisição e **nunca** é gravada em disco; apenas o avatar 2D final é salvo em `data/uploads/photobooth/` com metadados e código curto de 4 caracteres em `data/photobooth/index.json` (com endpoints de exclusão e limpeza de sessão).

### 3. Resolução Automática de Rede LAN para QR Code (`server/photobooth/networkUrl.ts`)
- **Escolha:** Quando a TV acessa via `http://localhost:5000/cabine` (necessário para liberação de webcam sem HTTPS local), `resolvePublicBaseUrl` usa `PUBLIC_BASE_URL`, `HOST_LAN_IP`, ou detecta automaticamente o IPv4 da rede local; dentro de container Docker, quando apenas uma interface bridge `172.16–31.x` é visível, sinaliza `needsPublicUrlConfig` para permitir configurar o IP real do host diretamente no modal ou em `/configuracoes`.

### 4. Visão Computacional Local (`@mediapipe/tasks-vision`) — Detecção Multi-Pessoa
- **Escolha:** Executar `FaceDetector` (`blaze_face_short_range.tflite`) 100% localmente no navegador com binários WASM em `client/public/mediapipe/wasm/` (sincronizados por `script/build.ts`) e fallback automático `GPU → CPU`, sem depender de CDN externa em eventos ao vivo.
- **Filtro anti-figurantes e estabilidade:** `client/src/lib/photoboothVisionRules.ts` filtra rostos pequenos ao fundo (`< 45%` da altura do maior rosto ou `< 8%` da altura do quadro) e rostos cortados nas bordas, estabilizando a contagem com mediana temporal de até 5 ciclos (`~160ms/ciclo`).
- **Enquadramento e resolução adaptativos:** A captura sobe para `MAX_DIMENSION = 1280` no cliente. No Gemini direto (`server/photobooth/styles.ts` e `photoboothStylizer.ts`), 1 pessoa usa `1:1` (`512` em `gemini-3*`), 2–3 pessoas usam `4:3` (`1K` em `gemini-3*`), e 4+ pessoas usam `16:9` (`1K` em `gemini-3*`), mantendo o fluxo 3D (`server/avatar/avatarStylizer.ts`) estritamente em A-pose (`1:1`, `1K`) para 1 pessoa.

---

## Endurecimento, Observabilidade, Concorrência e Modularização (Etapas 1–6)

### 1. Executor Unificado de Testes (`script/run-tests.mjs` + `npm test`)
- **Escolha:** Substituir listas manuais em linha de comando por `script/run-tests.mjs` acionado via `npm test`, descobrindo recursivamente `*.test.ts` em `client/`, `server/` e `shared/` e executando em `node --import tsx --test`.
- **Por quê:** Garante compatibilidade idêntica entre Linux e Windows PowerShell 5.1, evita esquecer novas suítes no README/CI e garante execução segura de `client/src/lib/basePath.ts` fora do Vite.
- **Alternativa descartada:** Manter glob POSIX no `package.json` (`tsx --test "**/*.test.ts"`), que falha no shell padrão do Windows quando não expandido.
- **Custo:** Ordem alfabética fixa de execução das suítes e dependência de `tsx` instalado em dev.

### 2. Observabilidade, Contrato de Erros e Graceful Shutdown (`server/http/observability.ts`, `server/http/shutdown.ts`)
- **Escolha:** Injetar `requestIdMiddleware` (`X-Request-Id`), logging estruturado sem PII/corpos de resposta em API (`apiRequestLoggerMiddleware`), handler de erro padronizado em JSON sem `throw err` pós-resposta (`createErrorHandlerMiddleware`), endpoint `GET /api/health` (retornando `200`/`503`) e encerramento gracioso em `SIGTERM`/`SIGINT`.
- **Por quê:** Facilita diagnóstico em produção com correlação por requisição, impede vazamento acidental de dados pessoais/chaves em logs e evita encerramento abrupto com conexões ativas ou derrubada de processo após `res.json`.
- **Alternativa descartada:** Biblioteca externa de logging pesado (ex.: Pino/Winston), que aumentaria dependências e bundle CJS sem necessidade para container único.
- **Custo:** Cabeçalho extra `X-Request-Id` nas respostas e pequena sobrecarga de formatação por requisição HTTP.

### 3. Endurecimento de Segurança, Upload e Rede (`server/http/mediaValidation.ts`, `server/http/rateLimit.ts`, `server/routes/avatars.ts`, `server/realtime/wsHub.ts`)
- **Escolha:** Exigir vínculo/ownership por campanha nos endpoints de jobs de avatares (`GET/POST /api/campaigns/:slug/avatars/*`), proteção `masterAuth` para mutações na biblioteca global de avatares, validação por magic bytes + sanitização de SVG para uploads em campanhas/photobooth/avatares, `decodeURIComponent` protegido contra URI malformada, `rateLimit` em memória com teto máximo de chaves (PIN, check-in, WebSocket e `/api/tts/announce`), `maxPayload: 64KB` no WebSocket e bind exclusivo `127.0.0.1:8484:8484` para o callback OAuth no `docker-compose.yml`.
- **Por quê:** Elimina riscos de IDOR entre campanhas, previne MIME spoofing/XSS via SVG, impede queda do servidor por parâmetros malformados e contém força bruta de PIN e abuso de TTS/WebSocket sem depender de Redis externo.
- **Alternativa descartada:** Store distribuído (Redis) para rate limit, desnecessário dado o modelo de instância única.
- **Custo:** Estado de rate limit reside em memória do processo (reinicia ao reiniciar o container).

### 4. Serialização de Concorrência e Escrita Atômica (`server/storage/atomicWrite.ts`, `FileSettingsStore`, `FileCampaignStore`)
- **Escolha:** Centralizar gravações JSON no helper `atomicWriteJson` (`.tmp` único + `rename` com retry para `EPERM`/`EBUSY` no Windows e remoção de `.tmp` órfãos), serializar mutações em `FileSettingsStore` via fila `withWriteLock` atualizando cache em memória somente após persistência em disco, corrigir `withLock` em `FileCampaignStore` (`next.then(release, release)`) evitando `UnhandledPromiseRejection` e tornar `POST /draws/:drawId/absent` idempotente.
- **Por quê:** Previne corrupção/perda de gravações simultâneas em configurações, campanhas e avatares e estabiliza operações em filesystem Windows.
- **Alternativa descartada:** Migração imediata para SQLite/PostgreSQL, fora do escopo e da portabilidade atual sem banco externo.
- **Custo:** Escritas concorrentes na mesma store ficam serializadas sequencialmente em memória por processo.

### 5. Lint Estrutural e Modularização do Código (`eslint.config.mjs` + Etapa 6)
- **Escolha:** Adotar ESLint 9 flat config com `max-lines: 800`, `max-lines-per-function: 50` (ignorando linhas em branco e comentários) e `max-depth: 4`, fatiando todos os 11 arquivos originais acima de 800 linhas (`shared/campaignSchema.ts`, `server/routes/campaigns.ts`, `server/elevenlabsAuth.ts`, `GiftBoxStage.tsx`, `FestiveBackdrop.tsx`, `Botelinho3D.tsx`, `CameraMirrorStage.tsx`, `PrizeStudioTab.tsx`, `ThemeStudio.tsx`, `CheckinPage.tsx` e `home.tsx`) em módulos e hooks coesos até eliminar totalmente `LEGACY_FILES_OVER_800`.
- **Por quê:** Mantém componentes 3D, painéis administrativos e rotas de domínio legíveis, testáveis isoladamente e protegidos contra regressão de tamanho em futuras alterações.
- **Alternativa descartada:** Manter arquivos monolíticos com supressão permanente de lint ou reescrever toda a árvore legada `< 800` linhas (`LEGACY_FUNCTION_LIMIT_EXCEPTIONS`) de uma vez.
- **Custo:** Maior número de submódulos focados por domínio e manutenção temporária de `LEGACY_FUNCTION_LIMIT_EXCEPTIONS` apenas para funções pré-existentes em arquivos `< 800` linhas.

---

## Controle de Escala de Avatares nos Sorteios & Pipeline 14 Clipes (Beatriz)

### 1. Escala Ordenada e Rotação Configurável (`avatarPool` + `drawsPerAvatar`)
- **Escolha:** Estender `ThemeStageSchema` (`shared/campaign/themeSchema.ts`) com `avatarPool?: string[]` (IDs ordenados entre `"default"`, `"secret"` e avatares customizados `av-*`) e `drawsPerAvatar: number` (`1..20`, padrão `3`), mantendo `avatarMode` e `activeAvatarId` sincronizados via `buildStagePatchFromLineup` (`client/src/lib/avatarCatalog.ts`).
- **Por quê:** Preserva 100% de compatibilidade com campanhas e templates legados sem `avatarPool`, permite selecionar de 1 a N avatares (inclusive alternar entre Botelinho + Beatriz ou escalar múltiplos customizados) tanto em `/avatares` (`CampaignAvatarAssignmentPanel`) quanto em `/evento/:slug/estudio` (`AvatarLineupSelector`), e limpa automaticamente IDs excluídos em `handleDeleteAvatar` (`server/routes/avatars.ts`).

### 2. Animação 3D da Beatriz com 14 Clipes Nativos (`blender_work/beatriz-animated.glb`)
- **Escolha:** Retargeting em espaço de mundo compensado pela pose de descanso dos 65 ossos `mixamorig:*` (4 ações do `botelinho-2.glb` + `comemorar`/`acenar` do `secret.glb`), criação de pálpebras (`Beatriz_Eyelids_Mesh` com `Blink`), cavidade bucal (`Beatriz_Mouth_Mesh`) e shape keys labiais (`MouthOpen`, `MouthO`, `MouthWide`, `MouthClose`), exportando NLA unificada (`falar_boca` com 97 frames) sem câmeras/luzes para registro na biblioteca global (`/avatares`).
- **Por quê:** Dispensa retargeting em tempo de execução (`usedDonorClips: false`) e ativa piscadas acompanhantes + lip-sync nativo em `Botelinho3D` exatamente como no Botelinho e no Avatar Secreto.

---

## Estúdio de Avatares 3D em `/avatares` (Layout Mestre-Detalhe + Ações Contextuais)

### 1. Arquitetura em 3 Colunas com Cartões Contextuais (`AvatarsPage.tsx` & `client/src/components/avatars/*`)
- **Escolha:** Reorganizar `/avatares` em três colunas (`AvatarRosterSidebar` à esquerda com todos os avatares nativos + customizados, `AvatarHeroStage` escuro ao centro como palco WebGL protagonista com dock de testes, e inspetor à direita com `AvatarVoiceCard`, `AvatarEventScheduleCard` e `AvatarModelActionsCard` em modo leitura por padrão e edição mútua exclusiva sob demanda), movendo o fluxo de criação/importação (Foto + IA 2 passos, 2D direto → 3D e upload `.glb`) para `AvatarCreateModal` acionado por `+ Novo Avatar`.
- **Por quê:** Elimina a competição visual entre formulário de criação, lista de biblioteca e painel de escala, garante que jobs 3D longos continuem sendo monitorados em `useAvatarCreationFlow` mesmo se o modal for minimizado e remove todas as exceções de ESLint (`max-lines-per-function: 50`, `max-depth: 4`) da árvore de avatares mantendo `AvatarLineupSelector.tsx` intacto para `/evento/:slug/estudio`.

---

## Tela QR / Cartaz A4 de Check-in (`/evento/:slug/checkin-qr`) & Carregamento LAN

### 1. Tela Dupla Totem + Impressão A4 (`CheckinQrPrintPage.tsx`, `CheckinQrPoster.tsx`, `qrPrintHelpers.ts`)
- **Escolha:** Criar a rota dedicada `/evento/:slug/checkin-qr` separada do formulário de preenchimento `/evento/:slug/checkin`, com alternância entre **Tela QR (Totem/TV)** (polling leve de 5s em `/api/campaigns/:slug/checkin-info` sem exigir PIN) e **Cartaz A4** (`@page { size: A4 portrait; margin: 10mm; }`), usando `joinPublicUrl` com `APP_BASE_PATH` (preservando sub-paths como `/sorteio-pmm`), foco padrão no QR Code único do link HTTPS online (com toggle opcional para o QR de Wi-Fi `WIFI:T:WPA;...;;`) e `checkinIpRateLimiter` ajustado para `2000 req/min` por IP em `server/routes/checkin.ts` para evitar falso `429` atrás de proxy reverso/CGNAT.
- **Por quê:** Permite exibir o QR Code em um monitor na entrada ou imprimir o cartaz A4 com link editável para qualquer rota/sub-path sem empurrar centenas de participantes no 4G/5G para o roteador Wi-Fi local, mantendo `/evento/:slug/checkin` focado apenas no participante confirmar seu nome.

### 2. Fontes Não-Bloqueantes para Redes LAN Isoladas (`client/index.html`)
- **Escolha:** Carregar o stylesheet do Google Fonts com `media="print" onload="this.media='all'"` e fallback `<noscript>`.
- **Por quê:** Em eventos onde o roteador bloqueia acesso à internet (WAN) dos celulares conectados no Wi-Fi local do check-in, evita que o navegador do participante fique bloqueado aguardando timeout externo antes de renderizar a página.

---

## Álbum do Evento, Marca d'Água "Confra SEMAD", Instagram & Exemplos Editáveis

### 1. Pós-Processamento em Servidor com `sharp` + Pasta Privada `originals/` (`server/photobooth/imagePostProcessor.ts`)
- **Escolhido:** Aplicar a marca d'água configurável por evento (`ThemePhotoboothSchema`, padrão `"Confra SEMAD"`) e renderizar os cards Instagram (`feed` 1080×1350, `story` 1080×1920, `square` 1080×1080) no servidor usando `sharp` com SVG sanitizado (`escapeXml`), mantendo o master limpo em `data/photobooth/originals/` (fora de `/uploads`) e a versão marcada em `data/uploads/photobooth/`.
- **Por quê:** Garante que o download direto, o "pressionar e segurar" no iOS/Android e o pacote `.ZIP` contenham a marca d'água gravada na imagem, sem duplicar a assinatura ao compor cards `4:5`/`9:16`/`1:1`.
- **Alternativa descartada:** Processamento apenas em Canvas no cliente (não gravaria marca d'água em downloads diretos nem no ZIP do servidor) ou uso de binários externos como ImageMagick.
- **Custo:** Inclusão de `sharp` nas dependências de runtime e instalação de `fontconfig ttf-dejavu` + `sharp` na etapa `production` do `Dockerfile`.

### 2. Exportação `.ZIP` em TypeScript Puro + Galeria `album.html` Offline (`zipBuilder.ts`, `offlineAlbumHtml.ts`)
- **Escolhido:** Gerar pacotes PKZIP diretamente com `node:zlib` (`STORE` para imagens, `DEFLATE` para HTML/JSON) contendo todas as fotos do evento, `manifesto.json` e `album.html` autocontido, protegido por autenticação de operador e rate limit (10 req/min).
- **Por quê:** Zero dependências extras no bundle `dist/index.cjs`, abertura imediata do álbum com 2 cliques em qualquer computador sem servidor, e proteção contra saturação da rede Wi-Fi por downloads simultâneos em massa.
- **Alternativa descartada:** Instalar pacotes como `archiver`/`jszip` ou liberar `.zip` sem autenticação para todos os celulares da festa.
- **Custo:** O ZIP completo é montado em memória durante a requisição (adequado para eventos de até 2000 avatares).

### 3. Persistência por Evento (`campaignSlug`), Arquivamento Seguro e Exemplos Editáveis
- **Escolhido:** Vincular fotos por `campaignSlug` em `PhotoboothStore` (teto ampliado para 2000 registros), substituir a limpeza do mural ao vivo por arquivamento não-destrutivo (`POST /api/photobooth/albums/:slug/archive-mural`), adicionar trava `albumLocked` (`409 ALBUM_LOCKED`), página `/evento/:slug/album` com Slideshow + QR Code integrada ao `ReportView`, e upload/reset das miniaturas de exemplo em `/configuracoes` (`settingsPhotoboothExamples.ts`).
- **Por quê:** Impede perda acidental das fotos ao limpar o mural da cabine ou reiniciar o sorteio e permite personalizar os exemplos dos estilos sem rebuild.
- **Alternativa descartada:** Armazenar álbuns apenas no `localStorage` do navegador (se perderia ao trocar de dispositivo).
- **Custo:** Fotos legadas geradas antes da atualização ficam sem `campaignSlug` até o operador clicar em "Importar para este álbum".








---

## Plataforma Modular de Eventos PMM (Fases 1 a 7)

### Fase 1 — Contrato Modular, Presets & Migração SQL (`shared/`, `sql/`, `server/`)
- **Schema tipado de 14 módulos (`shared/campaign/modulesSchema.ts`)**: `inscricao`, `checkin`, `cracha`, `convidados`, `acessibilidade`, `buffet`, `kits`, `programacao`, `sorteio`, `cerimonial`, `enquetes`, `album`, `certificados` e `nps`, cada qual com `enabled` e sub-configurações validadas via Zod.
- **Presets & Retrocompatibilidade**: 5 presets prontos (`confra`, `seminario`, `cerimonia`, `oficina`, `livre`) e `resolveCampaignModules(campaign)` garantindo que campanhas legadas sem `modules` (ex.: `dsti-2026`) mantenham `inscricao`, `checkin`, `sorteio`, `kits`, `buffet` e `convidados` ativos.
- **Entidades modulares opcionais (`shared/campaign/modularEntities.ts`)**: extensões opcionais em `CampaignSchema`, `DrawRecordSchema` e `CampaignParticipantSchema`.
- **Banco Oracle (`sql/06_modular_events_migration.sql`)**: script DDL revisável para Oracle 19c / `WE8MSWIN1252` (não executado automaticamente).
- **API & Auditoria**: `GET /api/presets`, `presetId`/`modules` em `POST /api/campaigns` e `PATCH /api/campaigns/:slug`, guarda `assertModuleEnabled` (`403 MODULE_DISABLED`) e logs `CAMPAIGN_CREATED` / `CAMPAIGN_MODULES_UPDATED` em `EVT_AUDITORIA`.

### Fase 2 — Hub Multi-Evento & Wizard Modular Mobile-First (`client/src/components/hub/`)
- **Hub (`CampaignHub.tsx`)**: KPIs 2×2 mobile → 4 cols tablet, busca + filtros por status, cards em 1 col → 2 col → 3 col com chips de módulos ativos/desligados e menu preservando todas as rotas legadas (`Palco 3D`, `Estúdio`, `Controle Remoto`, `Check-in QR`, `Participantes`).
- **Wizard em 3 passos (`CreateEventWizard.tsx`)**: carrossel de presets com `scroll-snap` no mobile → grid 5 cols em `md:`, switches dos 14 módulos com sub-configurações inline e resumo/preview ao vivo conectado a `POST /api/campaigns`.

### Fase 3 — Painel Adaptativo & Pré-inscrição Dinâmica
- **Painel Modular (`/evento/:slug/painel`, `EventPanelPage.tsx`)**: `tab-strip` horizontal + `bottom-nav` + bottom-sheet `Módulos` no mobile; sidebar adaptativa em `lg:`. Bloqueio de URL direta a módulo desligado com `ModuleDisabledEmptyState`.
- **Formulário Dinâmico (`PreRegistrationPage.tsx`, `server/routes/preRegistration.ts`)**: `GET /api/campaigns/:slug/public-config` e validação condicional por módulo (`kits`, `buffet`, `convidados`, `acessibilidade` LBI, LGPD).

### Fase 4 — Crachás Digitais/Impressos, Convidados VIP & Acessibilidade (LBI)
- **Credencial pública (`/evento/:slug/portal`, `/evento/:slug/credencial`, `ParticipantPortalPage.tsx`)**: QR SVG real (`qrcode`), sem exposição de CPF, selos condicionais para Nº da Sorte, Vouchers Buffet, Kits e Acompanhantes.
- **Estúdio de Crachás (`BadgesStudioTab.tsx`)**: categorias (`Servidor`, `VIP`, `Palestrante`, `Imprensa`, `Staff`), modos de impressão `@media print` para A4 (8 por folha) e térmica 100×150mm.
- **Convidados & LBI (`server/routes/modular/credentialRoutes.ts`)**: acompanhantes múltiplos respeitando `maxCompanions` com check-in individual e resumo operacional LBI (`/operational/lbi-summary`).

### Fase 5 — Buffet, Mapa da Cozinha PDF & Vouchers por QR
- **Backend (`server/routes/modular/buffetRoutes.ts`)**: CRUD de turnos (`coffee`, `almoco`, `coquetel`, `jantar`), cálculo automático de cabeças (titulares + acompanhantes), PDF enxuto Mapa da Cozinha (`pdfkit`), emissão e baixa **idempotente** de vouchers (`409 VOUCHER_ALREADY_REDEEMED` em reuso) com auditoria em `EVT_AUDITORIA`.
- **Frontend**: `BuffetPanelTab.tsx` e `BuffetScannerPage.tsx` (`/evento/:slug/buffet-scanner`) com barras de progresso e alertas críticos destacados.

### Fase 6 — Número da Sorte & Impressora Bluetooth (ESC/POS + Fallback)
- **Backend (`luckyNumberGenerator.ts`, `luckyNumberRoutes.ts`)**: geração única sequencial ou aleatória 4 dígitos, disparo automático opcional no check-in (`checkin.ts`, `participantRoutes.ts`), status `gerado`/`impresso`/`reimpresso`/`invalidado` e inclusão de `participantLuckyNumber` em `DrawRecord`.
- **Frontend (`client/src/lib/thermalPrinter.ts`, `RaffleLuckyTab.tsx`, `LuckyMediaPreview.tsx`)**: geradores ESC/POS puros para Ticket 58mm e Pulseira Tyvek (com sanitização ASCII PT-BR, QR nativo ESC/POS e chunking BLE), driver `Web Bluetooth` e fallback automático via `window.print` / PDF (AirPrint / iOS Safari).

### Fase 7 — Programação, Cerimonial, Certificados, NPS & Relatórios Dinâmicos
- **Programação & Cerimonial (`scheduleCeremonialRoutes.ts`, `SchedulePanelTab.tsx`, `CeremonialPanelTab.tsx`)**: CRUD de sessões/salas com lotação, lista de espera automática e check-in por sessão; precedência da mesa diretora e roteiro minuto a minuto imprimível.
- **Certificados & NPS (`postEventRoutes.ts`, `CertificatesPanelTab.tsx`, `CertificateValidatePage.tsx`)**: emissão em lote respeitando frequência mínima, PDF (`pdfkit`) com QR Code PNG (`qrcode`), validação pública (`/certificado/validar/:code`) com `rateLimit` e pesquisa NPS (`1..5`) com resumo estatístico.
- **Relatórios Dinâmicos (`reportsHelpers.ts`, `reports.ts`, `ReportsPanelTab.tsx`, `ReportsPage.tsx`)**: resumo, colunas/abas Excel (`.xlsx`) e seções PDF gerados **exclusivamente** para os módulos ativos, mantendo retrocompatibilidade integral com `dsti-2026`.
