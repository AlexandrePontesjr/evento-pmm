import { useState } from "react";
import { Box, Loader2, Plus, Trash2 } from "lucide-react";
import type { CustomAvatar } from "@shared/campaignSchema";
import type { StageAvatarConfig } from "@/lib/avatarCatalog";
import { campaignApi } from "@/lib/campaignApi";
import { useToast } from "@/hooks/use-toast";
import { getAvatarOriginSummary } from "./avatarStudioHelpers";

interface AvatarModelActionsCardProps {
  avatar: StageAvatarConfig;
  customAvatar?: CustomAvatar;
  onCreateAnother: () => void;
  onDeleted: (nextAvatars: CustomAvatar[], removedId: string) => void;
}

function useDeleteCustomAvatar(
  customAvatar: CustomAvatar | undefined,
  onDeleted: (nextAvatars: CustomAvatar[], removedId: string) => void
) {
  const { toast } = useToast();
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (!customAvatar) return;
    if (!window.confirm(`Remover o avatar "${customAvatar.displayName}" da biblioteca global?`)) return;
    setDeleting(true);
    try {
      const res = await campaignApi.deleteGlobalAvatar(customAvatar.id);
      onDeleted(res.avatars, customAvatar.id);
      toast({ title: `Avatar "${customAvatar.displayName}" removido da biblioteca.` });
    } catch (err) {
      toast({
        title: "Erro ao remover avatar",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  return { deleting, handleDelete };
}

/** Bottom inspector card showing model provenance and create/remove actions. */
export default function AvatarModelActionsCard({
  avatar,
  customAvatar,
  onCreateAnother,
  onDeleted,
}: AvatarModelActionsCardProps) {
  const { deleting, handleDelete } = useDeleteCustomAvatar(customAvatar, onDeleted);
  const meta = getAvatarOriginSummary(avatar, customAvatar);

  return (
    <article
      data-testid="avatar-model-actions-card"
      className="rounded-[18px] bg-white border-[1.5px] border-slate-200/90 p-4 shadow-sm grid gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-slate-900">
          <Box className="w-3.5 h-3.5 text-[#1e7880]" />
          Modelo &amp; Ações
        </h3>
      </div>
      <div className="text-[12.5px] text-slate-500 leading-relaxed">
        Origem: <strong className="text-slate-900">{meta.origin}</strong> · {meta.compatibility}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onCreateAnother}
          data-testid="button-card-create-avatar"
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-[11.5px] font-bold text-slate-900 transition"
        >
          <Plus className="w-3.5 h-3.5" />
          Criar outro
        </button>
        {customAvatar && (
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={deleting}
            data-testid="button-delete-avatar"
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-2 text-[11.5px] font-bold text-rose-600 transition disabled:opacity-50"
          >
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            Remover
          </button>
        )}
      </div>
    </article>
  );
}
