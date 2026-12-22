import type { ThemePack } from "./themeSchema";
import type { Campaign, CampaignTemplate } from "./campaignEntities";

export const DEFAULT_DSTI_THEME: ThemePack = {
  branding: {
    eventTitle: "Confraternização",
    accentText: "DSTI/SEMAD",
    titleSuffix: "e convidados",
    subtitle: "Faça upload do arquivo CSV, importe com IA ou monte a lista manualmente",
    yearBadge: "2026",
    footerEyebrow: "Desenvolvido por",
    footerMeta: "DSTI / SEMAD",
    logoUrl: "/pmm.svg",
  },
  palette: {
    primary: "#1e7880",
    secondary: "#e45a67",
    accent: "#f6a429",
    background: "#fdf3e3",
    backgroundEnd: "#f6e4ca",
    surface: "#fffdf9",
    foreground: "#18364a",
    confettiColors: ["#ffc845", "#f27d89", "#1e7880", "#5cc4c6", "#f6a429", "#4f92c9", "#2aa889"],
    giftBoxColor: "#e45a67",
    giftRibbonColor: "#ffd447",
    fairyLightColors: ["#1fc0d2", "#ffc633", "#f74e6c", "#4cd4df"],
  },
  stage: {
    uiStyle: "clay",
    stageType: "gift_box_3d",
    backdropStyle: "christmas",
    showFairyLights: true,
    avatarMode: "rotating",
    spinTickDelayMs: 75,
    openingDurationMs: 1600,
  },
  voice: {
    tone: "festive",
    voiceSlot: "default",
    openingMessage:
      "Bem-vindos à Confraternização DSTI/SEMAD! Que este momento traga muita alegria, sorte e celebração para todos!",
    announcementTemplates: [
      "Ebaaa! Parabéns, {{nome}}! Você ganhou {{premio}}!",
      "Uhuuu! Que alegria! O grande sorteado foi {{nome}}! Parabéns!",
      "Aêêê! Muitos parabéns, {{nome}}! Que momento incrível!",
      "Que maravilha! A sorte brilhou para você, {{nome}}! Parabéns!",
    ],
    absentTemplates: [
      "Poxa, {{nome}} não apareceu! Vamos girar a sorte novamente para {{premio}}!",
      "Quem piscou perdeu a vez! Re-sorteando {{premio}} agora!",
    ],
    pronunciationGlossary: {
      DSTI: "Dê ésse tê í",
      SEMAD: "Semádi",
      PMM: "Pê ême ême",
    },
  },
  transparencyCards: [
    {
      title: "Mesma chance",
      description: "Sorteador digital seguro que trata todos os números da sorte de forma idêntica.",
    },
    {
      title: "Zero interferência",
      description: "Ao clicar em Sortear!, a escolha já é feita e auditada. A caixa abrindo é pura diversão.",
    },
    {
      title: "Sem repetições",
      description: "Número da sorte premiado vai direto para o placar e dá vez aos colegas.",
    },
    {
      title: "Tudo ao vivo",
      description: "Nada combinado antes: tudo é decidido na hora, na frente de todos.",
    },
  ],
};

export const TEMPLATE_SEMAD_THEME: ThemePack = {
  branding: {
    eventTitle: "Encontro Anual",
    accentText: "SEMAD",
    titleSuffix: "Servidores em Destaque",
    subtitle: "Evento institucional com premiações especiais e check-in ao vivo",
    yearBadge: "2026",
    footerEyebrow: "Realização",
    footerMeta: "Secretaria Municipal de Administração — SEMAD",
    logoUrl: "/pmm.svg",
  },
  palette: {
    primary: "#164e87",
    secondary: "#d99b26",
    accent: "#28927c",
    background: "#eef4fb",
    backgroundEnd: "#dbe8f6",
    surface: "#ffffff",
    foreground: "#12263a",
    confettiColors: ["#164e87", "#d99b26", "#28927c", "#5ea3e0", "#f4c95d", "#ffffff"],
    giftBoxColor: "#164e87",
    giftRibbonColor: "#f4c95d",
    fairyLightColors: ["#3b82f6", "#f4c95d", "#28927c", "#93c5fd"],
  },
  stage: {
    uiStyle: "corporate",
    stageType: "corporate_stage",
    backdropStyle: "institutional",
    showFairyLights: false,
    avatarMode: "none",
    spinTickDelayMs: 70,
    openingDurationMs: 1700,
  },
  voice: {
    tone: "institutional",
    voiceSlot: "default",
    openingMessage:
      "Sejam muito bem-vindos ao Encontro Anual da SEMAD! Vamos celebrar o trabalho de cada servidor com premiações especiais.",
    announcementTemplates: [
      "Parabéns, {{nome}}! Você acaba de conquistar {{premio}} no evento da SEMAD!",
      "Uma salva de palmas para {{nome}}! Ganhador de {{premio}}!",
      "A sorte sorriu para {{nome}}! Pode vir buscar {{premio}}!",
    ],
    absentTemplates: [
      "Parece que {{nome}} não está no auditório neste momento. Vamos realizar um novo sorteio para {{premio}}!",
    ],
    pronunciationGlossary: {
      SEMAD: "Semádi",
      DSTI: "Dê ésse tê í",
      PMM: "Pê ême ême",
    },
  },
  transparencyCards: [
    {
      title: "Sorteio Auditável",
      description: "Cada sorteio gera um código hash SHA-256 registrando horário, prêmio e lista elegível.",
    },
    {
      title: "Check-in Confirmado",
      description: "Integração com presença ao vivo por QR Code para premiar quem está no evento.",
    },
    {
      title: "Re-sorteio Transparente",
      description: "Ausências ficam registradas na ata oficial e o prêmio retorna automaticamente à disputa.",
    },
    {
      title: "Relatório Imediato",
      description: "Ata oficial e lista de entregas por setor exportáveis ao final do evento.",
    },
  ],
};

export const TEMPLATE_CONFRA_GALA_SEMAD_THEME: ThemePack = {
  branding: {
    eventTitle: "CONFRA DA",
    accentText: "SEMAD",
    titleSuffix: "Vamos celebrar!",
    subtitle: "Noite de gala, brinde e sorteio ao vivo com avatares 3D",
    yearBadge: "2026",
    footerEyebrow: "Realização",
    footerMeta: "Prefeitura de Manaus · SEMAD",
    logoUrl: "/pmm.svg",
  },
  palette: {
    primary: "#d4a034",
    secondary: "#9e1622",
    accent: "#ffe28a",
    background: "#680a12",
    backgroundEnd: "#380408",
    surface: "#4c070e",
    foreground: "#fff8eb",
    confettiColors: ["#ffe28a", "#d4a034", "#fff4dc", "#c92a38", "#f5c147", "#f2a65a"],
    giftBoxColor: "#8c101b",
    giftRibbonColor: "#f2c963",
    fairyLightColors: ["#ffe28a", "#f5c147", "#fff6d6", "#e69b35"],
  },
  stage: {
    uiStyle: "gala",
    stageType: "gift_box_3d",
    backdropStyle: "confra_gala",
    showFairyLights: false,
    avatarMode: "rotating",
    avatarPool: ["default", "beatriz", "secret", "renatinho"],
    drawsPerAvatar: 2,
    spinTickDelayMs: 75,
    openingDurationMs: 1650,
  },
  voice: {
    tone: "festive",
    voiceSlot: "default",
    openingMessage:
      "Sejam bem-vindos à Confra da SEMAD! Vamos celebrar juntos com brindes especiais e muita alegria!",
    announcementTemplates: [
      "Brinde especial para {{nome}}! Parabéns, você ganhou {{premio}} na Confra da SEMAD!",
      "Vamos celebrar! O grande sorteado da rodada é {{nome}}! Parabéns!",
      "Aplausos para {{nome}}! Que momento inesquecível na Confra da SEMAD!",
    ],
    absentTemplates: [
      "Poxa, {{nome}} não está presente agora! Vamos girar a sorte novamente para {{premio}}!",
      "A festa continua! Re-sorteando {{premio}} agora mesmo!",
    ],
    pronunciationGlossary: {
      SEMAD: "Semádi",
      DSTI: "Dê ésse tê í",
      PMM: "Pê ême ême",
    },
  },
  transparencyCards: [
    {
      title: "Mesma chance",
      description: "Sorteador digital criptográfico que garante igualdade absoluta entre todos os bilhetes.",
    },
    {
      title: "Zero interferência",
      description: "Ao acionar o sorteio, a escolha é registrada instantaneamente com hash de auditoria SHA-256.",
    },
    {
      title: "Sem repetições",
      description: "Cada participante premiado vai para o placar oficial e dá oportunidade aos colegas.",
    },
    {
      title: "Tudo ao vivo",
      description: "Decisão transparente no telão, acompanhada pelos avatares 3D da celebração.",
    },
  ],
};

export const TEMPLATE_NATAL_BOLA_CRISTAL_SEMAD_THEME: ThemePack = {
  branding: {
    eventTitle: "NATAL DA",
    accentText: "SEMAD",
    titleSuffix: "A magia de fazer a diferença",
    subtitle: "Globo de neve 3D que revela o sorteado com magia natalina e avatares",
    yearBadge: "2026",
    footerEyebrow: "Prefeitura de Manaus",
    footerMeta: "SEMAD · Gente que trabalha",
    logoUrl: "/pmm.svg",
  },
  palette: {
    primary: "#e4b444",
    secondary: "#1f6b41",
    accent: "#8ed6ff",
    background: "#7b0e17",
    backgroundEnd: "#42050b",
    surface: "#520810",
    foreground: "#fff9f0",
    confettiColors: ["#ffe28a", "#8ed6ff", "#ffffff", "#e4b444", "#2f8f5b", "#ff6b6b"],
    giftBoxColor: "#9c1420",
    giftRibbonColor: "#f3c95b",
    fairyLightColors: ["#ffe28a", "#ff6b6b", "#f5c147", "#8ed6ff"],
  },
  stage: {
    uiStyle: "natal_luxo",
    stageType: "crystal_ball_3d",
    backdropStyle: "natal_guirlanda",
    showFairyLights: true,
    avatarMode: "rotating",
    avatarPool: ["default", "beatriz", "secret", "renatinho"],
    drawsPerAvatar: 2,
    spinTickDelayMs: 75,
    openingDurationMs: 1750,
  },
  voice: {
    tone: "affectionate",
    voiceSlot: "default",
    openingMessage:
      "Bem-vindos ao Natal da SEMAD! A magia de fazer a diferença está no trabalho diário de quem cuida da nossa gente!",
    announcementTemplates: [
      "A bola de cristal brilhou para {{nome}}! Parabéns, você ganhou {{premio}} no Natal da SEMAD!",
      "Que magia incrível! O sorteado da vez é {{nome}}! Muitos parabéns!",
      "O Natal da SEMAD celebra {{nome}}, ganhador de {{premio}}!",
    ],
    absentTemplates: [
      "Parece que {{nome}} não está aqui neste momento! Vamos ativar a bola de cristal novamente para {{premio}}!",
      "Re-sorteando {{premio}} agora mesmo no Natal da SEMAD!",
    ],
    pronunciationGlossary: {
      SEMAD: "Semádi",
      DSTI: "Dê ésse tê í",
      PMM: "Pê ême ême",
    },
  },
  transparencyCards: [
    {
      title: "Magia com auditoria",
      description: "Cada sorteio registra um código hash SHA-256 verificável em tempo real.",
    },
    {
      title: "Mesma chance",
      description: "Todos os servidores elegíveis concorrem em igualdade matemática absoluta.",
    },
    {
      title: "Sem repetições",
      description: "Participante contemplado entra no placar oficial e libera a sorte para os colegas.",
    },
    {
      title: "Tudo ao vivo",
      description: "A bola de cristal quebra na hora, revelando o vencedor na frente de todos.",
    },
  ],
};

export const TEMPLATE_BRINDE_DOURADO_SEMAD_THEME: ThemePack = {
  branding: {
    eventTitle: "CONFRA DA",
    accentText: "SEMAD",
    titleSuffix: "Vamos celebrar!",
    subtitle: "Edição diurna champanhe e carmim para máxima nitidez sob luz natural",
    yearBadge: "2026",
    footerEyebrow: "Realização",
    footerMeta: "Prefeitura de Manaus · SEMAD",
    logoUrl: "/pmm.svg",
  },
  palette: {
    primary: "#8b0e1a",
    secondary: "#c99224",
    accent: "#1e6b45",
    background: "#fff7e8",
    backgroundEnd: "#f4dfb8",
    surface: "#fffdf9",
    foreground: "#3b0b11",
    confettiColors: ["#8b0e1a", "#c99224", "#f5c953", "#1e6b45", "#d94b58", "#fff3cf"],
    giftBoxColor: "#9b1420",
    giftRibbonColor: "#f5c953",
    fairyLightColors: ["#f5c147", "#c81e30", "#ffe28a", "#267a4d"],
  },
  stage: {
    uiStyle: "editorial_gold",
    stageType: "gift_box_3d",
    backdropStyle: "brinde_dourado",
    showFairyLights: true,
    avatarMode: "rotating",
    avatarPool: ["default", "beatriz", "secret", "renatinho"],
    drawsPerAvatar: 2,
    spinTickDelayMs: 75,
    openingDurationMs: 1600,
  },
  voice: {
    tone: "energetic",
    voiceSlot: "default",
    openingMessage:
      "Bom dia e bem-vindos à Confra da SEMAD! Vamos celebrar juntos com muita energia, prêmios e diversão!",
    announcementTemplates: [
      "Viva! Parabéns, {{nome}}! Você acaba de ganhar {{premio}} na Confra da SEMAD!",
      "Que alegria! O grande sorteado desta rodada é {{nome}}! Parabéns!",
      "Uma salva de palmas para {{nome}}, ganhador de {{premio}}!",
    ],
    absentTemplates: [
      "Ops, {{nome}} não estava por perto! Vamos girar a sorte de novo para {{premio}}!",
      "Sem perder o ritmo! Re-sorteando {{premio}} agora!",
    ],
    pronunciationGlossary: {
      SEMAD: "Semádi",
      DSTI: "Dê ésse tê í",
      PMM: "Pê ême ême",
    },
  },
  transparencyCards: [
    {
      title: "Mesma chance",
      description: "Sorteador digital criptográfico que trata todos os participantes elegíveis de forma justa.",
    },
    {
      title: "Zero interferência",
      description: "A escolha é registrada com hash SHA-256 no instante do clique em Sortear.",
    },
    {
      title: "Sem repetições",
      description: "Cada vencedor sobe ao placar oficial para que mais colegas sejam premiados.",
    },
    {
      title: "Tudo ao vivo",
      description: "Visual claro de alto contraste para telões diurnos com avatares 3D ao vivo.",
    },
  ],
};

export function createSeedDstiCampaign(now = new Date().toISOString()): Campaign {
  return {
    id: "cmp-dsti-2026",
    slug: "dsti-2026",
    name: "Confraternização DSTI/SEMAD 2026",
    description: "Evento oficial da DSTI/SEMAD com palco 3D festivo e anúncio neural.",
    status: "live",
    checkinMode: "pre_registered",
    requireCheckinForDraw: false,
    allowRepeatWinners: false,
    showPrizeDisplay: true,
    showStageControls: true,
    theme: DEFAULT_DSTI_THEME,
    prizeGroups: [],
    prizes: [
      {
        id: "prize-dsti-1",
        order: 0,
        title: "Kit Café Especial",
        description: "Caneca térmica + café gourmet",
        tier: "standard",
        quantity: 2,
      },
      {
        id: "prize-dsti-2",
        order: 1,
        title: "Fone Bluetooth",
        description: "Cancelamento de ruído ativo",
        tier: "special",
        quantity: 1,
      },
      {
        id: "prize-dsti-3",
        order: 2,
        title: "Prêmio Master Surpresa",
        description: "Grande prêmio da confraternização",
        tier: "master",
        quantity: 1,
      },
    ],
    participants: [],
    draws: [],
    createdAt: now,
    updatedAt: now,
  };
}

function makeTemplate(
  id: string,
  name: string,
  description: string,
  tags: string[],
  theme: CampaignTemplate["theme"],
  samplePrizes: CampaignTemplate["samplePrizes"],
  createdAt: string,
  sourceCampaignSlug?: string
): CampaignTemplate {
  return {
    id, name, description, tags, theme, samplePrizeGroups: [], samplePrizes,
    ...(sourceCampaignSlug ? { sourceCampaignSlug } : {}),
    createdAt,
  };
}

export function createSeedTemplates(now = new Date().toISOString()): CampaignTemplate[] {
  return [
    makeTemplate("tpl-dsti-festivo", "Confraternização Festiva (Natal / Fim de Ano)", "Visual festivo quente com luzinhas 3D, caixa de presente e avatares animados.", ["natal", "confraternizacao", "festivo", "3d"], DEFAULT_DSTI_THEME, [
      { id: "tpl-p-1", order: 0, title: "Brinde Festivo", tier: "standard", quantity: 3 },
      { id: "tpl-p-2", order: 1, title: "Prêmio Especial", tier: "special", quantity: 1 },
      { id: "tpl-p-3", order: 2, title: "Grande Prêmio Master", tier: "master", quantity: 1 },
    ], now, "dsti-2026"),
    makeTemplate("tpl-semad-institucional", "Evento Institucional SEMAD", "Paleta azul e dourado elegante para encontros de secretarias, fóruns e premiações oficiais.", ["semad", "institucional", "corporativo", "governo"], TEMPLATE_SEMAD_THEME, [
      { id: "tpl-s-1", order: 0, title: "Kit Institucional", tier: "standard", quantity: 5 },
      { id: "tpl-s-2", order: 1, title: "Vale Experiência", tier: "special", quantity: 2 },
      { id: "tpl-s-3", order: 2, title: "Prêmio Destaque do Ano", tier: "master", quantity: 1 },
    ], now),
    makeTemplate("tpl-confra-gala-semad", "Confra Gala SEMAD (Bordô & Ouro)", "Noite de gala Art Déco inspirada na arte Confra da SEMAD: bordô veludo, ouro champanhe, presente 3D rubi e avatares.", ["semad", "confra", "gala", "ouro", "avatares"], TEMPLATE_CONFRA_GALA_SEMAD_THEME, [
      { id: "tpl-cg-1", order: 0, title: "Brinde Celebração", tier: "standard", quantity: 3 },
      { id: "tpl-cg-2", order: 1, title: "Prêmio Especial Gala", tier: "special", quantity: 1 },
      { id: "tpl-cg-3", order: 2, title: "Grande Prêmio Confra SEMAD", tier: "master", quantity: 1 },
    ], now),
    makeTemplate("tpl-natal-bola-cristal-semad", "Natal Mágico SEMAD (Bola de Cristal 3D)", "Inspirado no Natal da SEMAD: guirlanda dourada, neve e Bola de Cristal 3D que estilhaça para revelar o sorteado, com avatares.", ["semad", "natal", "bola-de-cristal", "3d", "avatares"], TEMPLATE_NATAL_BOLA_CRISTAL_SEMAD_THEME, [
      { id: "tpl-nc-1", order: 0, title: "Lembrança Natalina", tier: "standard", quantity: 3 },
      { id: "tpl-nc-2", order: 1, title: "Prêmio Especial de Natal", tier: "special", quantity: 1 },
      { id: "tpl-nc-3", order: 2, title: "Grande Prêmio Magia do Natal", tier: "master", quantity: 1 },
    ], now),
    makeTemplate("tpl-brinde-dourado-semad", "Brinde Dourado SEMAD (Edição Diurna)", "Versão clara champanhe e carmim para ambientes iluminados (09h–16h), com ornamentos 3D dourados, presente rubi e avatares.", ["semad", "diurno", "champanhe", "ouro", "avatares"], TEMPLATE_BRINDE_DOURADO_SEMAD_THEME, [
      { id: "tpl-bd-1", order: 0, title: "Kit Brinde Dourado", tier: "standard", quantity: 3 },
      { id: "tpl-bd-2", order: 1, title: "Prêmio Especial SEMAD", tier: "special", quantity: 1 },
      { id: "tpl-bd-3", order: 2, title: "Grande Prêmio Celebração", tier: "master", quantity: 1 },
    ], now),
  ];
}
