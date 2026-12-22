import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getElevenLabsSubscription,
  listElevenLabsVoices,
  type ElevenLabsSubscriptionSummary,
  type ElevenLabsVoiceSummary,
} from "@/lib/elevenlabsApi";

export const ELEVENLABS_VOICES_QUERY_KEY = ["elevenlabs", "voices"] as const;
export const ELEVENLABS_SUBSCRIPTION_QUERY_KEY = ["elevenlabs", "subscription"] as const;

export function useElevenLabsVoices(enabled = true) {
  const queryClient = useQueryClient();

  const voicesQuery = useQuery({
    queryKey: ELEVENLABS_VOICES_QUERY_KEY,
    queryFn: listElevenLabsVoices,
    enabled,
    staleTime: 60_000,
    retry: false,
  });

  const subscriptionQuery = useQuery({
    queryKey: ELEVENLABS_SUBSCRIPTION_QUERY_KEY,
    queryFn: getElevenLabsSubscription,
    enabled,
    staleTime: 60_000,
    retry: false,
  });

  const refetchAll = useCallback(async () => {
    await Promise.all([voicesQuery.refetch(), subscriptionQuery.refetch()]);
  }, [voicesQuery.refetch, subscriptionQuery.refetch]);

  const invalidateVoices = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ELEVENLABS_VOICES_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: ELEVENLABS_SUBSCRIPTION_QUERY_KEY }),
    ]);
  }, [queryClient]);

  return {
    voices: (voicesQuery.data?.voices ?? []) as ElevenLabsVoiceSummary[],
    fetchedAt: voicesQuery.data?.fetchedAt,
    subscription: (subscriptionQuery.data ?? null) as ElevenLabsSubscriptionSummary | null,
    isLoading: voicesQuery.isLoading || subscriptionQuery.isLoading,
    isFetching: voicesQuery.isFetching || subscriptionQuery.isFetching,
    voicesError: voicesQuery.error instanceof Error ? voicesQuery.error.message : null,
    subscriptionError:
      subscriptionQuery.error instanceof Error ? subscriptionQuery.error.message : null,
    refetchAll,
    invalidateVoices,
  };
}

export function useAudioPreviewPlayer(onError?: (message: string) => void) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setPlayingId(null);
  }, []);

  useEffect(() => stop, [stop]);

  const startSource = useCallback(
    async (id: string, src: string, isObjectUrl: boolean) => {
      if (playingId === id) {
        stop();
        return;
      }

      stop();
      if (isObjectUrl) {
        objectUrlRef.current = src;
      }

      const audio = new Audio(src);
      audioRef.current = audio;
      setPlayingId(id);

      audio.onended = () => {
        stop();
      };
      audio.onerror = () => {
        stop();
        onError?.("Não foi possível reproduzir este preview de áudio.");
      };

      try {
        await audio.play();
      } catch {
        stop();
        onError?.("O navegador bloqueou ou falhou ao reproduzir o áudio.");
      }
    },
    [onError, playingId, stop]
  );

  const playUrl = useCallback(
    async (id: string, url: string) => {
      await startSource(id, url, false);
    },
    [startSource]
  );

  const playBlob = useCallback(
    async (id: string, blob: Blob) => {
      const url = URL.createObjectURL(blob);
      await startSource(id, url, true);
    },
    [startSource]
  );

  return { playingId, playUrl, playBlob, stop };
}
