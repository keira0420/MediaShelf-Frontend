import { onBeforeUnmount, onMounted } from "vue";

export type MusicSummaryStatus = "SUCCESS" | "GENERATING" | "FAILED";

export interface MusicSummaryWsMessage {
    trackId: number;
    status: MusicSummaryStatus;
    result: string | null;
}

type MessageListener = (message: MusicSummaryWsMessage) => void;
type OpenListener = (isReconnect: boolean) => void;

const messageListeners = new Set<MessageListener>();
const openListeners = new Set<OpenListener>();

let socket: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempts = 0;
let shouldKeepAlive = false;
let connectedOnce = false;

function buildSummaryWsUrl(): string {
    const httpBase = String(import.meta.env.VITE_APP_INTERFACE_URL || "");
    const wsBase = httpBase.replace(/^http/i, "ws").replace(/\/+$/, "");
    return `${wsBase}/music/ws/music-summary-status`;
}

function clearReconnectTimer() {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
}

function isSocketAlive(): boolean {
    return socket != null && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING);
}

function scheduleReconnect() {
    if (!shouldKeepAlive || reconnectTimer) {
        return;
    }
    const delay = Math.min(10000, 1000 * Math.pow(2, reconnectAttempts));
    reconnectAttempts += 1;
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        ensureSocketConnected();
    }, delay);
}

function parseWsMessage(raw: unknown): MusicSummaryWsMessage | null {
    try {
        const data = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (!data || typeof data !== "object") {
            return null;
        }
        const message = data as Partial<MusicSummaryWsMessage>;
        if (typeof message.trackId !== "number") {
            return null;
        }
        if (message.status !== "SUCCESS" && message.status !== "GENERATING" && message.status !== "FAILED") {
            return null;
        }
        return {
            trackId: message.trackId,
            status: message.status,
            result: message.result ?? null
        };
    } catch (error) {
        return null;
    }
}

function handleSocketOpen() {
    const isReconnect = connectedOnce;
    connectedOnce = true;
    reconnectAttempts = 0;
    clearReconnectTimer();
    openListeners.forEach(listener => {
        listener(isReconnect);
    });
}

function handleSocketMessage(event: MessageEvent) {
    const message = parseWsMessage(event.data);
    if (!message) {
        return;
    }
    messageListeners.forEach(listener => {
        listener(message);
    });
}

function handleSocketClose() {
    socket = null;
    if (!shouldKeepAlive) {
        return;
    }
    scheduleReconnect();
}

function closeSocketIfIdle() {
    if (messageListeners.size !== 0 || openListeners.size !== 0) {
        return;
    }
    shouldKeepAlive = false;
    reconnectAttempts = 0;
    connectedOnce = false;
    clearReconnectTimer();

    if (socket) {
        socket.close();
        socket = null;
    }
}

function ensureSocketConnected() {
    shouldKeepAlive = true;
    if (isSocketAlive()) {
        return;
    }

    socket = new WebSocket(buildSummaryWsUrl());
    socket.onopen = handleSocketOpen;
    socket.onmessage = handleSocketMessage;
    socket.onclose = handleSocketClose;
    socket.onerror = () => {
    };
}

export function useMusicSummarySocket(onMessage: MessageListener, onOpen?: OpenListener) {
    onMounted(() => {
        messageListeners.add(onMessage);
        if (onOpen) {
            openListeners.add(onOpen);
        }
        ensureSocketConnected();
    });

    onBeforeUnmount(() => {
        messageListeners.delete(onMessage);
        if (onOpen) {
            openListeners.delete(onOpen);
        }
        closeSocketIfIdle();
    });
}
