import { useState } from "react";
import { speakCustomMessage } from "@/lib/speechService";
import VoicePickerSelect from "@/components/voice/VoicePickerSelect";
import type { CheckinMode, ThemePack, VoiceTone } from "@shared/campaignSchema";
import type { ElevenLabsVoiceSummary, ElevenLabsSubscriptionSummary } from "@/lib/elevenlabsApi";

const CHECKIN_OPTIONS: { id: CheckinMode; label: string }[] = [
  { id: "pre_registered", label: "Pré-registrado" },
  { id: "open_registration", label: "Aberto na hora" },
  { id: "disabled", label: "Desativado" },
];

function ThemeVoiceGlossaryEditor({
  glossary, onUpdateGlossary,
}: {
  glossary: Record<string, string>;
  onUpdateGlossary: (next: Record<string, string>) => void;
}) {
  const [glossaryKey, setGlossaryKey] = useState("");
  const [glossaryVal, setGlossaryVal] = useState("");

  const addEntry = () => {
    if (!glossaryKey.trim() || !glossaryVal.trim()) return;
    onUpdateGlossary({ ...glossary, [glossaryKey.trim()]: glossaryVal.trim() });
    setGlossaryKey("");
    setGlossaryVal("");
  };

  return (
    <div className="space-y-2 border-t border-slate-200 pt-3">
      <label className="text-xs font-bold text-slate-700">Glossário Fonético (Siglas)</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input value={glossaryKey} onChange={(e) => setGlossaryKey(e.target.value)} placeholder="Sigla (ex: SEMAD)" className="w-full sm:w-1/3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900" />
        <div className="flex gap-2 flex-1">
          <input value={glossaryVal} onChange={(e) => setGlossaryVal(e.target.value)} placeholder="Como pronunciar (ex: Semádi)" className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900" />
          <button type="button" onClick={addEntry} aria-label="Adicionar pronúncia ao glossário" className="rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white px-3.5 py-2 text-xs font-extrabold shrink-0">+</button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(glossary).map(([k, v]) => (
          <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">
            <strong>{k}</strong> → {v}
            <button type="button" onClick={() => { const next = { ...glossary }; delete next[k]; onUpdateGlossary(next); }} className="text-rose-600 font-black">×</button>
          </span>
        ))}
      </div>
    </div>
  );
}

function CheckinSecuritySection(props: {
  checkinMode: CheckinMode; setCheckinMode: (v: CheckinMode) => void;
  requireCheckin: boolean; setRequireCheckin: (v: boolean) => void;
  allowRepeat: boolean; setAllowRepeat: (v: boolean) => void; onFocusPreview?: (mode: "voice" | "qr") => void;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-slate-700 block">Modo de Check-in QR Code</label>
        <div className="flex flex-wrap gap-1.5">
          {CHECKIN_OPTIONS.map((opt) => (
            <button key={opt.id} type="button" onClick={() => { props.setCheckinMode(opt.id); props.onFocusPreview?.("qr"); }} className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${props.checkinMode === opt.id ? "border-[#1e7880] bg-[#eaf6f7] text-[#155c63]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{opt.label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer"><input type="checkbox" checked={props.requireCheckin} onChange={(e) => { props.setRequireCheckin(e.target.checked); props.onFocusPreview?.("qr"); }} className="w-4 h-4 rounded" />Sortear apenas com Check-in QR</label>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer"><input type="checkbox" checked={props.allowRepeat} onChange={(e) => { props.setAllowRepeat(e.target.checked); props.onFocusPreview?.("qr"); }} className="w-4 h-4 rounded" />Permitir ganhar mais de 1 prêmio</label>
      </div>
    </>
  );
}

export function ThemeVoiceSecurityTab(props: {
  draftTheme: ThemePack; setDraftTheme: (t: ThemePack) => void;
  elevenLabsVoices: ElevenLabsVoiceSummary[]; elevenLabsSubscription: ElevenLabsSubscriptionSummary | null;
  isFetchingVoices: boolean; refetchVoices: () => void;
  checkinMode: CheckinMode; setCheckinMode: (v: CheckinMode) => void;
  requireCheckin: boolean; setRequireCheckin: (v: boolean) => void;
  allowRepeat: boolean; setAllowRepeat: (v: boolean) => void; onFocusPreview?: (mode: "voice" | "qr") => void;
}) {
  const { draftTheme, setDraftTheme } = props;
  const updateVoice = (patch: Partial<ThemePack["voice"]>) => setDraftTheme({ ...draftTheme, voice: { ...draftTheme.voice, ...patch } });
  const testVoice = () => void speakCustomMessage(draftTheme.voice.openingMessage || "Teste de voz do sorteio!", { mode: "message", voice: draftTheme.voice.voiceSlot, customVoiceId: draftTheme.voice.customVoiceId, pronunciationGlossary: draftTheme.voice.pronunciationGlossary });
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-6 space-y-5">
      <div><h2 className="text-lg font-extrabold text-slate-900">Voz, Check-in & Segurança</h2><p className="text-xs text-slate-500 mt-0.5">Alterne a prévia ao lado para "Voz" ou "Check-in" para conferir como o público verá.</p></div>
      <CheckinSecuritySection checkinMode={props.checkinMode} setCheckinMode={props.setCheckinMode} requireCheckin={props.requireCheckin} setRequireCheckin={props.setRequireCheckin} allowRepeat={props.allowRepeat} setAllowRepeat={props.setAllowRepeat} onFocusPreview={props.onFocusPreview} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 pt-4">
        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-700">Tom da Locução</label>
          <select value={draftTheme.voice.tone} onChange={(e) => updateVoice({ tone: e.target.value as VoiceTone })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900">
            <option value="festive">Festivo e animado</option><option value="institutional">Institucional elegante</option><option value="affectionate">Carinhoso e acolhedor</option><option value="energetic">Energético / Show</option><option value="humorous">Bem-humorado</option>
          </select>
        </div>
        <VoicePickerSelect label="Voz ElevenLabs customizada (opcional)" value={draftTheme.voice.customVoiceId ?? ""} onChange={(nextVoiceId) => updateVoice({ customVoiceId: nextVoiceId.trim() || undefined })} voices={props.elevenLabsVoices} loading={props.isFetchingVoices} emptyLabel="Usar voz padrão configurada" allowManualFallback variant="studio" isFreeTier={props.elevenLabsSubscription?.isFreeTier} onSyncClick={props.refetchVoices} placeholder="Usa voz padrão do .env" />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2"><label className="text-xs font-bold text-slate-700">Mensagem de Abertura</label><button type="button" onClick={testVoice} className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-extrabold text-[#1e7880]">▶ Testar Voz Agora</button></div>
        <textarea rows={2} value={draftTheme.voice.openingMessage} onFocus={() => props.onFocusPreview?.("voice")} onChange={(e) => updateVoice({ openingMessage: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-900" />
      </div>
      <details className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 space-y-3">
        <summary className="cursor-pointer text-xs font-extrabold text-[#155c63]">Frases de Anúncio & Glossário Fonético ({Object.keys(draftTheme.voice.pronunciationGlossary).length} siglas)</summary>
        <div className="space-y-1 pt-2">
          <label className="text-xs font-bold text-slate-700">Frases de Anúncio (1 por linha — use {"{{nome}}"} e {"{{premio}}"})</label>
          <textarea rows={3} value={draftTheme.voice.announcementTemplates.join("\n")} onChange={(e) => { const lines = e.target.value.split("\n").map((l) => l.trim()).filter(Boolean); updateVoice({ announcementTemplates: lines.length > 0 ? lines : ["Parabéns, {{nome}}! Você ganhou {{premio}}!"] }); }} className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900" />
        </div>
        <ThemeVoiceGlossaryEditor glossary={draftTheme.voice.pronunciationGlossary} onUpdateGlossary={(pronunciationGlossary) => updateVoice({ pronunciationGlossary })} />
      </details>
    </section>
  );
}
