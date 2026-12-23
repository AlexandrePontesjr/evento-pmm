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
      className="rounded-2xl bg-white border border-[#DFDDD3] p-4 shadow-sm grid gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#0F2933]">
          <Box className="w-3.5 h-3.5 text-[#0D6E6E]" />
          Modelo &amp; Ações
        </h3>
      </div>
      <div className="text-[12.5px] text-[#4E636C] leading-relaxed">
        Origem: <strong className="text-[#0F2933]">{meta.origin}</strong> · {meta.compatibility}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onCreateAnother}
          data-testid="button-card-create-avatar"
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3 py-2 text-[11.5px] font-bold text-[#0F2933] transition"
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
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-rose-200 bg-[#FCEBEC] hover:bg-rose-100 px-3 py-2 text-[11.5px] font-bold text-[#C23640] transition disabled:opacity-50"
          >
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            Remover
          </button>
        )}
      </div>
    </article>
  );
}
