import { useParams } from "wouter";
import { Loader2 } from "lucide-react";
import { withBase } from "@/lib/basePath";
import type { CheckinParticipantItem } from "./checkin/checkinHelpers";
import { useCheckinState } from "./checkin/useCheckinState";
import { CheckinDirectoryCard } from "./checkin/CheckinDirectoryCard";
import { CheckinAddParticipantCard } from "./checkin/CheckinAddParticipantCard";
import { CheckinConfirmModal } from "./checkin/CheckinConfirmModal";
import { CheckinReceiptCard } from "./checkin/CheckinReceiptCard";

function CheckinCardBody({ state }: { state: ReturnType<typeof useCheckinState> }) {
  const info = state.info!;
  if (info.checkinMode === "disabled") {
    return (
      <div className="rounded-xl bg-[#fffbeb] border border-[#fde68a] p-4 text-sm font-bold text-[#92400e] text-center">
        O check-in por QR Code está desativado neste evento.
      </div>
    );
  }
  if (state.confirmedTicket) {
    return <CheckinReceiptCard ticket={state.confirmedTicket} onNewSearch={() => { state.setConfirmedTicket(null); state.setSearch(""); }} />;
  }
  if (state.canAddNew && state.showAddPanel) {
    return (
      <CheckinAddParticipantCard
        requiresPinForNew={state.requiresPinForNew} isAddUnlocked={state.isAddUnlocked}
        onLockPin={state.handleLockPin} onBackToSearch={() => state.setShowAddPanel(false)}
        pinInputRef={state.pinInputRef} pinInput={state.pinInput} setPinInput={state.setPinInput}
        pinError={state.pinError} setPinError={state.setPinError} verifyingPin={state.verifyingPin}
        onUnlockPin={(e) => void state.handleUnlockPin(e)}
        nameInputRef={state.nameInputRef} openNome={state.openNome} setOpenNome={state.setOpenNome}
        openSetor={state.openSetor} setOpenSetor={state.setOpenSetor} openCargo={state.openCargo} setOpenCargo={state.setOpenCargo}
        duplicateSuggestions={state.duplicateSuggestions} submittingNew={state.submittingNew}
        onSubmitRegistration={(e) => void state.handleOpenRegistration(e)}
        onConfirmExisting={(num) => void state.handleConfirmExisting(num)}
      />
    );
  }
  const onSelectParticipant = (person: CheckinParticipantItem) => {
    if (person.checkedIn) { state.setConfirmedTicket({ ...person, alreadyCheckedIn: true }); state.setSearch(""); return; }
    state.setPendingConfirmPerson(person);
  };
  return (
    <CheckinDirectoryCard
      info={info} canAddNew={state.canAddNew} requiresPinForNew={state.requiresPinForNew} isAddUnlocked={state.isAddUnlocked}
      search={state.search} setSearch={state.setSearch} matches={state.nameMatches} savedDeviceTicket={state.savedDeviceTicket}
      onViewSavedTicket={() => state.savedDeviceTicket && state.setConfirmedTicket(state.savedDeviceTicket)}
      onSelectParticipant={onSelectParticipant} onQuickAddFromSearch={state.handleQuickAddFromSearch}
    />
  );
}

function CheckinHeader({ name }: { name: string }) {
  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#dbe4e8] safe-top">
      <div className="max-w-[540px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src={withBase("/pmm.svg")} alt="PMM" className="h-7 w-auto shrink-0" />
          <span className="font-extrabold text-sm tracking-tight text-slate-900 truncate">{name}</span>
        </div>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#eef8f8] border border-[#a7d7db] text-[#155c63] text-[10px] font-extrabold uppercase tracking-wider shrink-0">Check-in</span>
      </div>
    </header>
  );
}

export default function CheckinPage() {
  const params = useParams<{ slug: string }>();
  const state = useCheckinState(params.slug || "dsti-2026");

  if (state.loading) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#eef3f5] text-slate-900 font-sans flex items-center justify-center p-6 font-bold gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#1e7880]" /><span>Carregando check-in...</span>
      </div>
    );
  }
  if (state.errorMsg || !state.info) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#eef3f5] text-slate-900 font-sans flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-[22px] bg-white border border-[#dbe4e8] shadow-xl p-6 text-center space-y-2">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Evento indisponível</h1>
          <p className="text-sm font-semibold text-slate-500">{state.errorMsg}</p>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="checkin-page" className="min-h-[100dvh] flex flex-col bg-gradient-to-b from-[#f8fafc] to-[#eef3f5] text-slate-900 font-sans safe-bottom">
      <CheckinHeader name={state.info.name} />
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-9">
        <section className="w-full max-w-[500px] rounded-[22px] bg-white border border-[#dbe4e8] shadow-md p-5 sm:p-7">
          <CheckinCardBody state={state} />
        </section>
      </main>
      {state.info.branding.footerMeta && (
        <footer className="text-center px-4 pb-5 text-xs font-semibold text-slate-500">{state.info.branding.footerMeta}</footer>
      )}
      <CheckinConfirmModal person={state.pendingConfirmPerson} isSubmitting={state.confirmingNumero !== null} onClose={() => state.setPendingConfirmPerson(null)} onConfirm={(num) => void state.handleConfirmExisting(num)} />
    </div>
  );
}
