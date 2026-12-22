import type { IncomingMessage, Server } from "node:http";
import type { Server as HttpsServer } from "node:https";
import { WebSocket, WebSocketServer } from "ws";
import { z } from "zod";
import {
  SLUG_PATTERN,
  type AvatarJob,
  type Campaign,
  type CustomAvatar,
  type DrawRecord,
} from "@shared/campaignSchema";
import type { ICampaignStore } from "../storage/campaignStore";
import { getSessionUser, type EnvResolver } from "../auth/oracleAuth";
import { executeCampaignDraw } from "../routes/campaigns/drawRoutes";

export type ClientRole = "stage" | "operator";

export type StageRuntimeState = {
  stagePhase: "idle" | "spinning" | "opening" | "winner";
  activePrizeId?: string;
  showQrOverlay: boolean;
  isVoiceEnabled: boolean;
  showPrizeDisplay: boolean;
  showStageControls: boolean;
  lastDraw?: DrawRecord | null;
  connectedStages: number;
  connectedOperators: number;
};

export type WsPublicCampaign = Campaign;

function sanitizeCampaignForWs(campaign: Campaign): WsPublicCampaign {
  return campaign;
}

export type ServerWsEvent =
  | {
      type: "STATE_SYNC";
      slug: string;
      runtime: StageRuntimeState;
      campaign: WsPublicCampaign;
    }
  | {
      type: "CAMPAIGN_UPDATED";
      slug: string;
      campaign: WsPublicCampaign;
      runtime: StageRuntimeState;
    }
  | {
      type: "OPERATOR_COMMAND";
      slug: string;
      command: OperatorCommand;
      issuedAt: string;
    }
  | {
      type: "CHECKIN_ADDED";
      slug: string;
      participantNumero: number;
      participantNome: string;
      checkedInCount: number;
      participantCount: number;
    }
  | {
      type: "DRAW_EXECUTED";
      slug: string;
      draw: DrawRecord;
      campaign: WsPublicCampaign;
      runtime: StageRuntimeState;
    }
  | {
      type: "AVATAR_JOB_UPDATED";
      slug: string;
      job: AvatarJob;
    }
  | {
      type: "AVATARS_UPDATED";
      avatars: CustomAvatar[];
    }
  | {
      type: "ERROR";
      code: string;
      message: string;
    };

export const OperatorCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("START_DRAW"), prizeId: z.string().optional() }),
  z.object({ action: z.literal("SELECT_PRIZE"), prizeId: z.string().optional() }),
  z.object({ action: z.literal("MARK_ABSENT_REDRAW"), drawId: z.string() }),
  z.object({ action: z.literal("TOGGLE_QR_OVERLAY"), visible: z.boolean().optional() }),
  z.object({ action: z.literal("TOGGLE_VOICE"), enabled: z.boolean().optional() }),
  z.object({ action: z.literal("TOGGLE_PRIZE_DISPLAY"), visible: z.boolean().optional() }),
  z.object({ action: z.literal("TOGGLE_STAGE_CONTROLS"), visible: z.boolean().optional() }),
  z.object({
    action: z.literal("PLAY_MESSAGE"),
    kind: z.enum(["opening", "closing", "custom"]),
    text: z.string().max(600).optional(),
  }),
  z.object({
    action: z.literal("STAGE_PHASE_REPORT"),
    phase: z.enum(["idle", "spinning", "opening", "winner"]),
  }),
]);

export type OperatorCommand = z.infer<typeof OperatorCommandSchema>;

interface ConnectedClient {
  ws: WebSocket;
  slug: string;
  role: ClientRole;
  isAlive: boolean;
}

interface RoomState {
  clients: Set<ConnectedClient>;
  stagePhase: StageRuntimeState["stagePhase"];
  activePrizeId?: string;
  showQrOverlay: boolean;
  isVoiceEnabled: boolean;
  showPrizeDisplay: boolean;
  showStageControls: boolean;
  lastDraw: DrawRecord | null;
}

export class CampaignWsHub {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, RoomState>();
  private readonly store: ICampaignStore;
  private readonly envResolver: EnvResolver;
  private readonly heartbeatTimer: NodeJS.Timeout;

  constructor(
    httpServer: Server | HttpsServer,
    store: ICampaignStore,
    envResolver: EnvResolver = () => process.env
  ) {
    this.store = store;
    this.envResolver = envResolver;
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

    this.attachServer(httpServer);

    this.heartbeatTimer = setInterval(() => {
      for (const room of Array.from(this.rooms.values())) {
        for (const client of Array.from(room.clients)) {
          if (!client.isAlive) {
            client.ws.terminate();
            room.clients.delete(client);
            continue;
          }
          client.isAlive = false;
          client.ws.ping();
        }
      }
    }, 25_000);
    this.heartbeatTimer.unref?.();
  }

  attachServer(server: Server | HttpsServer): void {
    server.on("upgrade", (req, socket, head) => {
      void this.handleUpgrade(req, socket, head);
    });
  }

  close(): void {
    clearInterval(this.heartbeatTimer);
    for (const room of Array.from(this.rooms.values())) {
      for (const client of Array.from(room.clients)) {
        client.ws.close();
      }
      room.clients.clear();
    }
    this.wss.close();
  }

  private getOrCreateRoom(slug: string, campaign?: Campaign): RoomState {
    let room = this.rooms.get(slug);
    if (!room) {
      room = {
        clients: new Set(),
        stagePhase: "idle",
        activePrizeId: campaign?.activePrizeId ?? campaign?.prizes[0]?.id,
        showQrOverlay: false,
        isVoiceEnabled: true,
        showPrizeDisplay: campaign?.showPrizeDisplay ?? true,
        showStageControls: campaign?.showStageControls ?? true,
        lastDraw: campaign?.draws[campaign.draws.length - 1] ?? null,
      };
      this.rooms.set(slug, room);
    }
    return room;
  }

  private buildRuntimeState(room: RoomState): StageRuntimeState {
    let connectedStages = 0;
    let connectedOperators = 0;
    for (const c of Array.from(room.clients)) {
      if (c.role === "stage") connectedStages += 1;
      if (c.role === "operator") connectedOperators += 1;
    }
    return {
      stagePhase: room.stagePhase,
      activePrizeId: room.activePrizeId,
      showQrOverlay: room.showQrOverlay,
      isVoiceEnabled: room.isVoiceEnabled,
      showPrizeDisplay: room.showPrizeDisplay,
      showStageControls: room.showStageControls,
      lastDraw: room.lastDraw,
      connectedStages,
      connectedOperators,
    };
  }

  private sendJson(ws: WebSocket, event: ServerWsEvent): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  }

  broadcastCampaignUpdated(campaign: Campaign): void {
    const room = this.rooms.get(campaign.slug);
    if (!room) return;
    room.activePrizeId = campaign.activePrizeId;
    room.showPrizeDisplay = campaign.showPrizeDisplay ?? true;
    room.showStageControls = campaign.showStageControls ?? true;
    room.lastDraw = campaign.draws[campaign.draws.length - 1] ?? null;
    if (campaign.draws.length === 0) {
      room.stagePhase = "idle";
    }
    const runtime = this.buildRuntimeState(room);
    const publicCampaign = sanitizeCampaignForWs(campaign);
    for (const client of Array.from(room.clients)) {
      this.sendJson(client.ws, {
        type: "CAMPAIGN_UPDATED",
        slug: campaign.slug,
        campaign: publicCampaign,
        runtime,
      });
    }
  }

  broadcastCheckinAdded(
    slug: string,
    payload: {
      participantNumero: number;
      participantNome: string;
      checkedInCount: number;
      participantCount: number;
    }
  ): void {
    const room = this.rooms.get(slug);
    if (!room) return;
    for (const client of Array.from(room.clients)) {
      this.sendJson(client.ws, {
        type: "CHECKIN_ADDED",
        slug,
        ...payload,
      });
    }
  }

  broadcastDrawExecuted(campaign: Campaign, draw: DrawRecord): void {
    const room = this.getOrCreateRoom(campaign.slug, campaign);
    room.activePrizeId = campaign.activePrizeId;
    room.lastDraw = draw;
    const hasConnectedStage = Array.from(room.clients).some((c) => c.role === "stage");
    if (hasConnectedStage) {
      room.stagePhase = "spinning";
    }
    const runtime = this.buildRuntimeState(room);
    const publicCampaign = sanitizeCampaignForWs(campaign);
    for (const client of Array.from(room.clients)) {
      this.sendJson(client.ws, {
        type: "DRAW_EXECUTED",
        slug: campaign.slug,
        draw,
        campaign: publicCampaign,
        runtime,
      });
    }
  }

  broadcastAvatarJobUpdated(slug: string, job: AvatarJob): void {
    const room = this.rooms.get(slug);
    if (!room) return;
    for (const client of Array.from(room.clients)) {
      this.sendJson(client.ws, {
        type: "AVATAR_JOB_UPDATED",
        slug,
        job,
      });
    }
  }

  broadcastAvatarsUpdated(avatars: CustomAvatar[]): void {
    for (const room of Array.from(this.rooms.values())) {
      for (const client of Array.from(room.clients)) {
        this.sendJson(client.ws, {
          type: "AVATARS_UPDATED",
          avatars,
        });
      }
    }
  }

  private async handleUpgrade(
    req: IncomingMessage,
    socket: import("node:stream").Duplex,
    head: Buffer
  ): Promise<void> {
    const rawUrl = req.url ?? "";
    const parsedUrl = new URL(rawUrl, "http://localhost");
    const match = parsedUrl.pathname.match(/^\/ws\/campaigns\/([^/]+)$/);
    if (!match) {
      return; // Let Vite HMR or other upgrade handlers handle non-campaign WS paths
    }

    let slug: string;
    try {
      slug = decodeURIComponent(match[1]).toLowerCase();
    } catch {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }

    if (!SLUG_PATTERN.test(slug)) {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }

    const roleParam = parsedUrl.searchParams.get("role");
    const role: ClientRole = roleParam === "operator" ? "operator" : "stage";

    const campaign = await this.store.getCampaignBySlug(slug);
    if (!campaign) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    if (role === "operator") {
      const user = await getSessionUser(req, this.envResolver());
      if (!user || (user.role !== "ADMIN" && user.role !== "OPERADOR")) {
        socket.write(user ? "HTTP/1.1 403 Forbidden\r\n\r\n" : "HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      void this.onConnection(ws, slug, role, campaign);
    });
  }

  private async onConnection(
    ws: WebSocket,
    slug: string,
    role: ClientRole,
    initialCampaign: Campaign
  ): Promise<void> {
    const room = this.getOrCreateRoom(slug, initialCampaign);
    const client: ConnectedClient = { ws, slug, role, isAlive: true };
    room.clients.add(client);

    ws.on("pong", () => {
      client.isAlive = true;
    });

    // Attach message & close listeners synchronously before any await to avoid missing early frames
    ws.on("message", async (rawData) => {
      try {
        const parsedJson = JSON.parse(rawData.toString("utf8"));
        const parsed = OperatorCommandSchema.safeParse(parsedJson);
        if (!parsed.success) {
          this.sendJson(ws, {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Comando WebSocket inválido.",
          });
          return;
        }

        const command = parsed.data;
        if (command.action === "STAGE_PHASE_REPORT") {
          room.stagePhase = command.phase;
          const fresh = (await this.store.getCampaignBySlug(slug)) ?? initialCampaign;
          const publicFresh = sanitizeCampaignForWs(fresh);
          const updatedRuntime = this.buildRuntimeState(room);
          for (const c of Array.from(room.clients)) {
            this.sendJson(c.ws, {
              type: "STATE_SYNC",
              slug,
              campaign: publicFresh,
              runtime: updatedRuntime,
            });
          }
          return;
        }

        if (client.role !== "operator" && command.action !== "TOGGLE_QR_OVERLAY") {
          this.sendJson(ws, {
            type: "ERROR",
            code: "FORBIDDEN",
            message: "Apenas o controle do operador pode disparar este comando.",
          });
          return;
        }

        if (command.action === "START_DRAW") {
          const outcome = await executeCampaignDraw(this.store, slug, {
            prizeId: command.prizeId,
          });
          if (!outcome.ok) {
            this.sendJson(ws, {
              type: "ERROR",
              code: outcome.code,
              message: outcome.message,
            });
            return;
          }
          this.broadcastDrawExecuted(outcome.campaign, outcome.draw);
          return;
        }

        let updatedCampaign: Campaign | null = null;
        if (command.action === "TOGGLE_QR_OVERLAY") {
          room.showQrOverlay =
            command.visible !== undefined ? command.visible : !room.showQrOverlay;
        } else if (command.action === "TOGGLE_VOICE") {
          room.isVoiceEnabled =
            command.enabled !== undefined ? command.enabled : !room.isVoiceEnabled;
        } else if (command.action === "TOGGLE_PRIZE_DISPLAY") {
          const nextVisible =
            command.visible !== undefined ? command.visible : !room.showPrizeDisplay;
          updatedCampaign = await this.store.updateCampaign(slug, (c) => ({
            ...c,
            showPrizeDisplay: nextVisible,
          }));
          room.showPrizeDisplay = nextVisible;
        } else if (command.action === "TOGGLE_STAGE_CONTROLS") {
          const nextVisible =
            command.visible !== undefined ? command.visible : !room.showStageControls;
          updatedCampaign = await this.store.updateCampaign(slug, (c) => ({
            ...c,
            showStageControls: nextVisible,
          }));
          room.showStageControls = nextVisible;
        } else if (command.action === "SELECT_PRIZE") {
          updatedCampaign = await this.store.updateCampaign(slug, (c) => ({
            ...c,
            activePrizeId: command.prizeId,
          }));
          room.activePrizeId = command.prizeId;
        }

        const issuedAt = new Date().toISOString();
        for (const c of Array.from(room.clients)) {
          this.sendJson(c.ws, {
            type: "OPERATOR_COMMAND",
            slug,
            command,
            issuedAt,
          });
        }

        const fresh =
          updatedCampaign ?? (await this.store.getCampaignBySlug(slug)) ?? initialCampaign;
        const publicFresh = sanitizeCampaignForWs(fresh);
        const updatedRuntime = this.buildRuntimeState(room);
        for (const c of Array.from(room.clients)) {
          this.sendJson(c.ws, {
            type: "STATE_SYNC",
            slug,
            campaign: publicFresh,
            runtime: updatedRuntime,
          });
        }
      } catch {
        this.sendJson(ws, {
          type: "ERROR",
          code: "BAD_JSON",
          message: "Payload WebSocket deve ser JSON válido.",
        });
      }
    });

    ws.on("close", async () => {
      room.clients.delete(client);
      if (room.clients.size === 0) {
        this.rooms.delete(slug);
        return;
      }
      const hasConnectedStage = Array.from(room.clients).some((c) => c.role === "stage");
      if (!hasConnectedStage) {
        room.stagePhase = "idle";
      }
      const fresh = await this.store.getCampaignBySlug(slug);
      if (!fresh) return;
      const publicFresh = sanitizeCampaignForWs(fresh);
      const updatedRuntime = this.buildRuntimeState(room);
      for (const c of Array.from(room.clients)) {
        this.sendJson(c.ws, {
          type: "STATE_SYNC",
          slug,
          campaign: publicFresh,
          runtime: updatedRuntime,
        });
      }
    });

    const latestCampaign = (await this.store.getCampaignBySlug(slug)) ?? initialCampaign;
    const publicLatest = sanitizeCampaignForWs(latestCampaign);
    const runtime = this.buildRuntimeState(room);
    for (const c of Array.from(room.clients)) {
      this.sendJson(c.ws, {
        type: "STATE_SYNC",
        slug,
        campaign: publicLatest,
        runtime,
      });
    }
  }
}
