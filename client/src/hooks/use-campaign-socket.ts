import { useCallback, useEffect, useRef, useState } from "react";
import { withBase } from "@/lib/basePath";
import type { PublicCampaign } from "@/lib/campaignApi";
import type { AvatarJob, CustomAvatar, DrawRecord } from "@shared/campaignSchema";

export type SocketConnectionStatus = "connecting" | "connected" | "reconnecting" | "forbidden";

export interface StageRuntimeState {
  stagePhase: "idle" | "spinning" | "opening" | "winner";
  activePrizeId?: string;
  showQrOverlay: boolean;
  isVoiceEnabled: boolean;
  showPrizeDisplay: boolean;
  showStageControls: boolean;
  lastDraw?: DrawRecord | null;
  connectedStages: number;
  connectedOperators: number;
}

export type OperatorCommand =
  | { action: "START_DRAW"; prizeId?: string }
  | { action: "SELECT_PRIZE"; prizeId?: string }
  | { action: "MARK_ABSENT_REDRAW"; drawId: string }
  | { action: "TOGGLE_QR_OVERLAY"; visible?: boolean }
  | { action: "TOGGLE_VOICE"; enabled?: boolean }
  | { action: "TOGGLE_PRIZE_DISPLAY"; visible?: boolean }
  | { action: "TOGGLE_STAGE_CONTROLS"; visible?: boolean }
  | { action: "PLAY_MESSAGE"; kind: "opening" | "closing" | "custom"; text?: string }
  | { action: "STAGE_PHASE_REPORT"; phase: "idle" | "spinning" | "opening" | "winner" };

interface UseCampaignSocketOptions {
  slug: string;
  role: "stage" | "operator";
  pin?: string;
  enabled?: boolean;
  onCampaignSync?: (campaign: PublicCampaign, runtime: StageRuntimeState) => void;
  onOperatorCommand?: (command: OperatorCommand) => void;
  onCheckinAdded?: (payload: {
    participantNumero: number;
    participantNome: string;
    checkedInCount: number;
    participantCount: number;
  }) => void;
  onDrawExecuted?: (draw: DrawRecord, campaign: PublicCampaign, runtime: StageRuntimeState) => void;
  onAvatarJobUpdated?: (job: AvatarJob) => void;
  onAvatarsUpdated?: (avatars: CustomAvatar[]) => void;
}

export function useCampaignSocket({
  slug,
  role,
  pin,
  enabled = true,
  onCampaignSync,
  onOperatorCommand,
  onCheckinAdded,
  onDrawExecuted,
  onAvatarJobUpdated,
  onAvatarsUpdated,
}: UseCampaignSocketOptions) {
  const [status, setStatus] = useState<SocketConnectionStatus>("connecting");
  const [runtime, setRuntime] = useState<StageRuntimeState>({
    stagePhase: "idle",
    showQrOverlay: false,
    isVoiceEnabled: true,
    showPrizeDisplay: true,
    showStageControls: true,
    connectedStages: 0,
    connectedOperators: 0,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const callbacksRef = useRef({
    onCampaignSync,
    onOperatorCommand,
    onCheckinAdded,
    onDrawExecuted,
    onAvatarJobUpdated,
    onAvatarsUpdated,
  });
  callbacksRef.current = {
    onCampaignSync,
    onOperatorCommand,
    onCheckinAdded,
    onDrawExecuted,
    onAvatarJobUpdated,
    onAvatarsUpdated,
  };

  useEffect(() => {
    if (!enabled || !slug) return;

    let cancelled = false;
    let attempts = 0;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({ role });
      if (pin) params.set("pin", pin);
      const url = `${protocol}//${window.location.host}${withBase(`/ws/campaigns/${encodeURIComponent(slug)}`)}?${params.toString()}`;

      setStatus(attempts === 0 ? "connecting" : "reconnecting");
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        attempts = 0;
        setStatus("connected");
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "STATE_SYNC" || msg.type === "CAMPAIGN_UPDATED") {
            if (msg.runtime) setRuntime(msg.runtime);
            if (msg.campaign) {
              callbacksRef.current.onCampaignSync?.(msg.campaign, msg.runtime);
            }
          } else if (msg.type === "OPERATOR_COMMAND" && msg.command) {
            callbacksRef.current.onOperatorCommand?.(msg.command);
          } else if (msg.type === "CHECKIN_ADDED") {
            callbacksRef.current.onCheckinAdded?.(msg);
          } else if (msg.type === "DRAW_EXECUTED" && msg.draw && msg.campaign) {
            if (msg.runtime) setRuntime(msg.runtime);
            callbacksRef.current.onDrawExecuted?.(msg.draw, msg.campaign, msg.runtime);
          } else if (msg.type === "AVATAR_JOB_UPDATED" && msg.job) {
            callbacksRef.current.onAvatarJobUpdated?.(msg.job);
          } else if (msg.type === "AVATARS_UPDATED" && Array.isArray(msg.avatars)) {
            callbacksRef.current.onAvatarsUpdated?.(msg.avatars);
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = (ev) => {
        if (cancelled) return;
        wsRef.current = null;
        if (ev.code === 1008 || ev.code === 4403) {
          setStatus("forbidden");
          return;
        }
        attempts += 1;
        setStatus("reconnecting");
        const delayMs = Math.min(1000 * Math.pow(1.6, attempts), 8000);
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [slug, role, pin, enabled]);

  const sendCommand = useCallback((command: OperatorCommand): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(command));
    return true;
  }, []);

  return {
    status,
    runtime,
    sendCommand,
  };
}
