import { useState, type ChangeEvent } from "react";
import { BookmarkPlus, Check, Sparkles, Upload } from "lucide-react";
import { withBase } from "@/lib/basePath";
import AvatarLineupSelector from "@/components/avatars/AvatarLineupSelector";
import {
  DRAWS_PER_AVATAR,
  buildStagePatchFromLineup,
  listAllAvailableAvatars,
  resolveAvatarLineup,
} from "@/lib/avatarCatalog";
import type {
  BackdropStyle,
  CampaignTemplate,
  CustomAvatar,
  StageType,
  ThemePack,
  UiStyle,
} from "@shared/campaignSchema";

const PALETTE_FIELDS = [
  ["primary", "Primária"],
  ["secondary", "Secundária"],
  ["accent", "Destaque"],
  ["background", "Fundo 1"],
  ["backgroundEnd", "Fundo 2"],
  ["foreground", "Texto"],
  ["giftBoxColor", "Caixa 3D"],
  ["giftRibbonColor", "Laço 3D"],
] as const;

const UI_STYLES: { id: UiStyle; label: string }[] = [
  { id: "clay", label: "Clay 3D" },
  { id: "gala", label: "Gala Bordô" },
  { id: "natal_luxo", label: "Natal Luxo" },
  { id: "editorial_gold", label: "Editorial Ouro" },
  { id: "corporate", label: "Institucional" },
  { id: "neon", label: "Neon Show" },
  { id: "minimal", label: "Minimalista" },
];

const STAGE_TYPES: { id: StageType; label: string }[] = [
  { id: "gift_box_3d", label: "Caixa 3D" },
  { id: "crystal_ball_3d", label: "Bola de Cristal 3D" },
  { id: "wheel_3d", label: "Roleta 3D" },
  { id: "corporate_stage", label: "Palco LED" },
];

const BACKDROPS: { id: BackdropStyle; label: string }[] = [
  { id: "christmas", label: "Festivo / Natal" },
  { id: "confra_gala", label: "Confra Gala" },
  { id: "natal_guirlanda", label: "Guirlanda Natal" },
  { id: "brinde_dourado", label: "Brinde Dourado" },
  { id: "institutional", label: "Institucional" },
  { id: "celebration", label: "Celebração" },
  { id: "minimal", label: "Minimalista" },
];

function SegmentedPicker<T extends string>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-bold text-[#4E636C] block">{label}</label>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              value === opt.id
                ? "border-[#0D6E6E] bg-[#E3F2F2] text-[#0D6E6E]"
                : "border-[#DFDDD3] bg-white text-[#4E636C] hover:bg-[#F4F3EE]"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function PromoteTemplateDetails(props: {
  draftTheme: ThemePack; updateBranding: (k: keyof ThemePack["branding"], v: string) => void;
  tplName: string; setTplName: (v: string) => void; tplDesc: string; setTplDesc: (v: string) => void;
  tplTags: string; setTplTags: (v: string) => void; isPromoting: boolean; onPromoteTemplate: () => void;
}) {
  return (
    <details className="rounded-xl border border-dashed border-[#C6C2B5] bg-[#F4F3EE]/70 p-3.5 space-y-3">
      <summary className="cursor-pointer text-xs font-extrabold text-[#0D6E6E]">Rodapé & Salvar como Template Reutilizável</summary>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
        <div className="space-y-1"><label className="text-xs font-bold text-[#4E636C]">Rodapé (Eyebrow)</label><input value={props.draftTheme.branding.footerEyebrow} onChange={(e) => props.updateBranding("footerEyebrow", e.target.value)} className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20 focus:outline-none" /></div>
        <div className="space-y-1"><label className="text-xs font-bold text-[#4E636C]">Rodapé (Assinatura)</label><input value={props.draftTheme.branding.footerMeta} onChange={(e) => props.updateBranding("footerMeta", e.target.value)} className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20 focus:outline-none" /></div>
      </div>
      <div className="border-t border-[#DFDDD3] pt-3 space-y-2">
        <div className="text-xs font-extrabold text-[#0F2933] flex items-center gap-1.5"><BookmarkPlus className="w-4 h-4 text-[#C23640]" />Salvar Visual como Template</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input type="text" value={props.tplName} onChange={(e) => props.setTplName(e.target.value)} placeholder="Nome do template" className="rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
          <input type="text" value={props.tplDesc} onChange={(e) => props.setTplDesc(e.target.value)} placeholder="Descrição breve" className="rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
          <div className="flex gap-2">
            <input type="text" value={props.tplTags} onChange={(e) => props.setTplTags(e.target.value)} placeholder="Tags" className="flex-1 min-w-0 rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
            <button type="button" onClick={props.onPromoteTemplate} disabled={props.isPromoting} className="rounded-xl bg-[#0F2933] hover:bg-[#193b47] text-white px-3.5 py-2 text-xs font-bold shrink-0 disabled:opacity-50 transition">{props.isPromoting ? "..." : "Salvar"}</button>
          </div>
        </div>
      </div>
    </details>
  );
}

export function ThemeIdentitySection(props: {
  campaignName: string; setCampaignName: (v: string) => void; draftTheme: ThemePack; setDraftTheme: (t: ThemePack) => void;
  onLogoUpload: (e: ChangeEvent<HTMLInputElement>) => void; tplName: string; setTplName: (v: string) => void;
  tplDesc: string; setTplDesc: (v: string) => void; tplTags: string; setTplTags: (v: string) => void;
  isPromoting: boolean; onPromoteTemplate: () => void;
}) {
  const { draftTheme, setDraftTheme } = props;
  const updateBranding = (key: keyof ThemePack["branding"], val: string) =>
    setDraftTheme({ ...draftTheme, branding: { ...draftTheme.branding, [key]: val } });
  return (
    <section className="rounded-2xl border border-[#DFDDD3] bg-white shadow-sm p-5 sm:p-6 space-y-5">
      <div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Estúdio · Identidade</span>
        <h2 className="text-xl font-bold text-[#0F2933] leading-tight">Identidade do Evento</h2>
        <p className="text-xs text-[#4E636C] mt-0.5">Veja na prévia ao lado onde cada texto aparece no telão.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="sm:col-span-2 space-y-1"><label className="text-xs font-bold text-[#4E636C]">Nome da Campanha</label><input value={props.campaignName} onChange={(e) => props.setCampaignName(e.target.value)} className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20 focus:outline-none" /></div>
        <div className="space-y-1"><label className="text-xs font-bold text-[#4E636C]">Título Principal</label><input value={draftTheme.branding.eventTitle} onChange={(e) => updateBranding("eventTitle", e.target.value)} className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20 focus:outline-none" /></div>
        <div className="space-y-1"><label className="text-xs font-bold text-[#4E636C]">Destaque (Sigla / Órgão)</label><input value={draftTheme.branding.accentText} onChange={(e) => updateBranding("accentText", e.target.value)} className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20 focus:outline-none" /></div>
        <div className="space-y-1"><label className="text-xs font-bold text-[#4E636C]">Sufixo do Título</label><input value={draftTheme.branding.titleSuffix} onChange={(e) => updateBranding("titleSuffix", e.target.value)} className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20 focus:outline-none" /></div>
        <div className="space-y-1"><label className="text-xs font-bold text-[#4E636C]">Selo / Ano</label><input value={draftTheme.branding.yearBadge} onChange={(e) => updateBranding("yearBadge", e.target.value)} className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:ring-2 focus:ring-[#0D6E6E]/20 focus:outline-none" /></div>
        <div className="sm:col-span-2 flex items-center gap-3 pt-1">
          <img src={withBase(draftTheme.branding.logoUrl || "/pmm.svg")} alt="Logo do evento" className="h-10 w-auto rounded-lg bg-white p-1 border border-[#DFDDD3]" />
          <label className="inline-flex items-center gap-2 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3.5 py-2 text-xs font-bold text-[#0F2933] cursor-pointer transition">
            <Upload className="w-4 h-4 text-[#0D6E6E]" />Trocar Logo do Evento
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={props.onLogoUpload} className="hidden" />
          </label>
        </div>
      </div>
      <PromoteTemplateDetails {...props} updateBranding={updateBranding} />
    </section>
  );
}

function StageTemplatePresets(props: {
  templates: CampaignTemplate[]; draftTheme: ThemePack; appliedTemplateId: string | null;
  applyBrandingFromPreset: boolean; setApplyBrandingFromPreset: (v: boolean) => void; onApply: (tpl: CampaignTemplate) => void;
}) {
  if (props.templates.length === 0) return null;
  const { draftTheme } = props;
  return (
    <div className="space-y-2.5 rounded-xl border border-[#DFDDD3] bg-[#F4F3EE]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[#0F2933] inline-flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-[#C9761F]" />Temas Prontos (Aplicar agora)</span>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#4E636C] cursor-pointer">
          <input type="checkbox" checked={props.applyBrandingFromPreset} onChange={(e) => props.setApplyBrandingFromPreset(e.target.checked)} className="w-3.5 h-3.5 rounded accent-[#0D6E6E]" />
          Aplicar textos do cabeçalho
        </label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {props.templates.map((tpl) => {
          const isMatched = props.appliedTemplateId === tpl.id || (draftTheme.stage.uiStyle === tpl.theme.stage.uiStyle && draftTheme.stage.backdropStyle === tpl.theme.stage.backdropStyle && draftTheme.palette.background.toLowerCase() === tpl.theme.palette.background.toLowerCase());
          return (
            <button key={tpl.id} type="button" data-testid={`button-apply-template-${tpl.id}`} onClick={() => props.onApply(tpl)} className={`text-left rounded-xl border p-2.5 transition flex flex-col justify-between gap-1.5 ${isMatched ? "border-[#0D6E6E] bg-[#E3F2F2]/80 shadow-sm" : "border-[#DFDDD3] bg-white hover:border-[#C6C2B5]"}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">{[tpl.theme.palette.background, tpl.theme.palette.primary, tpl.theme.palette.secondary, tpl.theme.palette.accent].map((hex, i) => <span key={i} className="w-3.5 h-3.5 rounded-full border border-[#0F2933]/15" style={{ backgroundColor: hex }} />)}</div>
                {isMatched && <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-[#0D6E6E]"><Check className="w-3 h-3" /> Ativo</span>}
              </div>
              <div className="text-xs font-extrabold text-[#0F2933] leading-snug">{tpl.name}</div>
              <div className="text-[10.5px] text-[#71858E] line-clamp-2 leading-snug">{tpl.description}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ThemeStageSection({ draftTheme, setDraftTheme, customAvatars, templates = [], onManageAvatars }: {
  draftTheme: ThemePack; setDraftTheme: (t: ThemePack) => void; customAvatars: CustomAvatar[]; templates?: CampaignTemplate[]; onManageAvatars: () => void;
}) {
  const [applyBrandingFromPreset, setApplyBrandingFromPreset] = useState(true);
  const [appliedTemplateId, setAppliedTemplateId] = useState<string | null>(null);
  const updateStage = (patch: Partial<ThemePack["stage"]>) => setDraftTheme({ ...draftTheme, stage: { ...draftTheme.stage, ...patch } });
  const allAvatars = listAllAvailableAvatars(customAvatars);
  const enabled = draftTheme.stage.avatarMode !== "none";
  const selectedIds = enabled ? resolveAvatarLineup(draftTheme.stage, customAvatars).map((a) => a.id) : [];

  const handleApplyTemplate = (tpl: CampaignTemplate) => {
    setDraftTheme({
      ...draftTheme, palette: { ...tpl.theme.palette }, stage: { ...tpl.theme.stage },
      branding: applyBrandingFromPreset
        ? { ...draftTheme.branding, eventTitle: tpl.theme.branding.eventTitle, accentText: tpl.theme.branding.accentText, titleSuffix: tpl.theme.branding.titleSuffix, subtitle: tpl.theme.branding.subtitle, footerEyebrow: tpl.theme.branding.footerEyebrow, footerMeta: tpl.theme.branding.footerMeta }
        : draftTheme.branding,
    });
    setAppliedTemplateId(tpl.id);
  };

  return (
    <section className="rounded-2xl border border-[#DFDDD3] bg-white shadow-sm p-5 sm:p-6 space-y-5">
      <div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Estúdio · Visual</span>
        <h2 className="text-xl font-bold text-[#0F2933] leading-tight">Palco, Estilo & Mascotes</h2>
        <p className="text-xs text-[#4E636C] mt-0.5">Aplique um tema pronto em 1 clique ou personalize o componente de animação do premiado e os avatares.</p>
      </div>
      <StageTemplatePresets templates={templates} draftTheme={draftTheme} appliedTemplateId={appliedTemplateId} applyBrandingFromPreset={applyBrandingFromPreset} setApplyBrandingFromPreset={setApplyBrandingFromPreset} onApply={handleApplyTemplate} />
      <SegmentedPicker label="Estilo Visual" value={draftTheme.stage.uiStyle} options={UI_STYLES} onChange={(uiStyle) => updateStage({ uiStyle })} />
      <SegmentedPicker label="Animação do Premiado (Palco Principal)" value={draftTheme.stage.stageType} options={STAGE_TYPES} onChange={(stageType) => updateStage({ stageType })} />
      <SegmentedPicker label="Cenário de Fundo" value={draftTheme.stage.backdropStyle} options={BACKDROPS} onChange={(backdropStyle) => updateStage({ backdropStyle })} />
      <label className="flex items-center gap-2 text-xs font-bold text-[#0F2933] cursor-pointer"><input type="checkbox" checked={draftTheme.stage.showFairyLights} onChange={(e) => updateStage({ showFairyLights: e.target.checked })} className="w-4 h-4 rounded accent-[#0D6E6E]" />Exibir pisca-pisca 3D no cabeçalho</label>
      <div className="space-y-2 border-t border-[#DFDDD3] pt-4">
        <div className="flex items-center justify-between gap-2"><label className="text-xs font-bold text-[#4E636C]">Mascotes / Avatares 3D no Palco</label><button type="button" onClick={onManageAvatars} className="text-xs font-bold text-[#0D6E6E] hover:underline">Gerenciar / Criar Avatares</button></div>
        <AvatarLineupSelector allAvatars={allAvatars} customAvatars={customAvatars} selectedIds={selectedIds} drawsPerAvatar={draftTheme.stage.drawsPerAvatar ?? DRAWS_PER_AVATAR} enabled={enabled} onChange={(next) => updateStage(buildStagePatchFromLineup(next.selectedIds, next.drawsPerAvatar, next.enabled))} variant="studio" />
      </div>
      <details className="rounded-xl border border-dashed border-[#C6C2B5] bg-[#F4F3EE]/70 p-3.5">
        <summary className="cursor-pointer text-xs font-extrabold text-[#0D6E6E]">Ajustar Cores Individuais (8 cores)</summary>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
          {PALETTE_FIELDS.map(([key, label]) => (
            <label key={key} className="space-y-1 text-xs font-bold text-[#4E636C]"><span className="block">{label}</span><input type="color" value={draftTheme.palette[key]} onChange={(e) => setDraftTheme({ ...draftTheme, palette: { ...draftTheme.palette, [key]: e.target.value } })} className="w-full h-9 rounded-lg border border-[#C6C2B5] cursor-pointer bg-white p-0.5" /></label>
          ))}
        </div>
      </details>
    </section>
  );
}
