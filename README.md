# Sorteio PMM

Aplicação web interativa para realização de sorteios, com interface festiva, elementos 3D, animações, criação de avatares 3D e anúncio de ganhadores por voz.

## Funcionalidades

- **Importação de participantes**: upload, check-in e listagem de participantes (inclusive a partir de CSV).
- **Palco de sorteio interativo**: efeitos de confete e cenas 3D em Three.js (`GiftBoxStage`, `Botelinho3D`, `PmmLogo3D`, `HeaderFairyLights3D`).
- **Anúncio por voz**: integração com **ElevenLabs** (API Keys multi-conta, OAuth pelo navegador, sincronização de vozes, clonagem instantânea, preview gratuito e ajustes finos por modelo) com fallback local no navegador (`@mintplex-labs/piper-tts-web`).
- **Avatares 3D**: estilização 2D em A-pose via Google Gemini API (`GEMINI_API_KEY`) + conversão 3D com rig Mixamo (Tripo 3D) ou upload direto de `.glb`.
- **Cabine Avatar 2D (`/cabine`)**: captura ao vivo pela webcam ou galeria com detecção local de múltiplos rostos (`@mediapipe/tasks-vision`), proporção/resolução adaptativa (1:1, 4:3, 16:9), geração direta via Google Gemini API (`GEMINI_API_KEY`) e download no celular por QR Code (`/cabine/foto/:idOrCode`).
- **Conexões e multi-contas no painel (`/configuracoes`)**: cadastro, teste e troca dinâmica entre chaves **Google Gemini**, **Tripo 3D** e **ElevenLabs** (API Key ou OAuth pelo navegador) sem reiniciar o servidor.

## Tecnologias

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Radix UI, Three.js, TanStack React Query, Wouter
- **Backend**: Node.js 20+, Express, TypeScript (`tsx`), Zod
- **Infraestrutura**: Docker (imagem única multi-stage enxuta) e Docker Compose

## Pré-requisitos

- [Node.js](https://nodejs.org/) 20+ (recomendado 24+) e npm
- Ou [Docker](https://www.docker.com/) e Docker Compose

## Como executar

### Localmente

```bash
# 1. Instalar dependências
npm install

# 2. (Opcional) Copiar variáveis padrão se desejar fallback via .env
#    Em uso normal, as chaves e contas podem ser configuradas direto em /configuracoes
cp .env.example .env

# 3. Rodar em modo de desenvolvimento
npm run dev
```

### Lint, testes, checagem de tipos e build

```bash
# Verificar limites estruturais e estilo (ESLint 9: max 800 linhas/arquivo, 50/função, depth 4)
npm run lint

# Verificar tipos TypeScript
npm run check

# Executar toda a suíte automatizada via script/run-tests.mjs (Node test runner + tsx)
npm test

# Gerar build de produção (raiz ou subpath configurável via VITE_BASE_PATH)
npm run build
# Exemplo subpath: VITE_BASE_PATH=/sorteio-pmm/ npm run build

# Iniciar em modo de produção (porta 5000, healthcheck em GET /api/health)
npm start
```

### Com Docker

```bash
# Recomendado: detecta automaticamente o IP da máquina na rede (HOST_LAN_IP) e sobe HTTP + HTTPS
npm run docker:up

# Ou diretamente com Docker Compose (defina HOST_LAN_IP no .env se quiser QR Codes com o IP da máquina)
docker compose up --build
```

A aplicação ficará disponível no IP da máquina em:
- **HTTP**: `http://<IP_DA_MAQUINA>:5000`
- **HTTPS (câmera ao vivo no celular / microfone via IP)**: `https://<IP_DA_MAQUINA>:5443` (certificado autoassinado persistido em `data/certs/`; no 1º acesso pelo celular, toque em *Avançado → Continuar*). Mesmo acessando via HTTP pelo IP, a Cabine 2D (`/cabine`) também oferece captura direta pela câmera nativa do celular e atalho para abrir em HTTPS.

## Limitações conhecidas

- A geração de avatares 2D (`/cabine`) e a estilização 2D por foto para Avatares 3D requerem uma `GEMINI_API_KEY` configurada em `/configuracoes` (ou `.env`). O upload direto de `.glb` e a conversão 2D → 3D via Tripo funcionam de forma independente.
- A webcam ao vivo (`getUserMedia`) na Cabine 2D (`/cabine`) e a gravação pelo microfone via IP exigem acesso em HTTPS (`https://<IP_DA_MAQUINA>:5443`, já habilitado automaticamente pelo servidor). Em HTTP por IP, a Cabine 2D usa a câmera nativa do celular (`capture`) como alternativa imediata.
- A clonagem instantânea de vozes e o uso de vozes da Voice Library via API da ElevenLabs dependem de plano compatível na conta ativa (contas gratuitas operam com vozes `premade`).
- Persistência baseada em arquivos JSON locais (`data/`), adequada para instância única; múltiplas réplicas simultâneas compartilhando o mesmo volume não são suportadas.
- Os arquivos legados listados em `LEGACY_FUNCTION_LIMIT_EXCEPTIONS` dentro de [eslint.config.mjs](eslint.config.mjs) mantêm isenção apenas de `max-lines-per-function` e `max-depth`, respeitando o teto estrito de 800 linhas/arquivo em 100% do repositório.
- Testes E2E em navegador real (WebGL/webcam física) não são executados automaticamente na suíte `npm test` (que cobre lógica pura, APIs HTTP/WebSocket, segurança, concorrência e contratos com mocks determinísticos).

## Estrutura do projeto

```text
├── client/src/
│   ├── components/
│   │   ├── botelinho/     # Runtime Three.js, controles de fala e helpers do mascote 3D
│   │   ├── festive/       # Ornamentos, caixas interativas e camadas do cenário festivo
│   │   ├── giftbox/       # Cena Three.js, geometrias, texturas e animador da caixa 3D
│   │   ├── photobooth/    # Viewfinder de câmera, overlays, hooks e helpers da Cabine 2D
│   │   └── prize-studio/  # Importação em lote, grupos, fila e ações de prêmios
│   └── pages/
│       ├── checkin/       # Diretório de check-in QR, cadastro aberto e helpers/testes
│       ├── home/          # Sincronização Socket/API, ações do sorteio, modais e palco principal
│       └── theme-studio/  # Estúdio de tema/voz/participantes e parser com testes
├── server/
│   ├── elevenlabs/        # Helpers CLI, bridge OAuth e resolução de ambiente ElevenLabs
│   ├── http/              # Observabilidade (requestId, health, erros), mídia e rate limit
│   ├── routes/campaigns/  # Rotas CRUD, participantes, prêmios e sorteios por campanha
│   └── storage/           # Escrita atômica com retry (Windows/POSIX) e stores em arquivo
├── shared/
│   └── campaign/          # Schemas Zod, temas, sorteios, prêmios e dados iniciais
├── script/
│   ├── run-tests.mjs      # Descoberta e execução unificada dos arquivos *.test.ts
│   ├── build.ts           # Sync MediaPipe WASM + Vite build + esbuild do servidor
│   └── docker-up.mjs      # Subida Docker com detecção de IP LAN
├── eslint.config.mjs      # Limites estruturais ESLint 9 (800/arquivo, 50/função, depth 4)
├── Dockerfile             # Build multi-stage enxuta (bundle único sem node_modules da app)
└── docker-compose.yml
```

## Licença

MIT
