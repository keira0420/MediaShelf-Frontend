import { onBeforeUnmount, onMounted } from "vue";

export type PictureIllustrationStatus = "SUCCESS" | "GENERATING" | "FAILED";

export interface PictureIllustrationWsMessage {
    fileId: number;
    requestId: string;
    status: PictureIllustrationStatus;
    result: string | null;
}

export interface PendingPictureIllustration {
    fileId: number;
    requestId: string;
    style: string;
    startedAt: number;
}

type MessageListener = (message: PictureIllustrationWsMessage) => void;
type OpenListener = (isReconnect: boolean) => void;

const pendingKeyPrefix = "picture-illustration-generating:";
export const ILLUSTRATION_PENDING_TIMEOUT_MS = 5 * 60 * 1000;
const messageListeners = new Set<MessageListener>();
const openListeners = new Set<OpenListener>();

let socket: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempts = 0;
let shouldKeepAlive = false;
let connectedOnce = false;

function pendingKey(fileId: number): string {
    return `${pendingKeyPrefix}${fileId}`;
}

export function createIllustrationRequestId(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function markPictureIllustrationPending(fileId: number, requestId: string, style: string): void {
    localStorage.setItem(pendingKey(fileId), JSON.stringify({
        fileId,
        requestId,
        style,
        startedAt: Date.now()
    }));
}

export function getPendingPictureIllustration(fileId: number): PendingPictureIllustration | null {
    const raw = localStorage.getItem(pendingKey(fileId));
    if (!raw) {
        return null;
    }
    try {
        const data = JSON.parse(raw) as Partial<PendingPictureIllustration>;
        if (data.fileId !== fileId || typeof data.style !== "string" || !data.style.trim()) {
            return null;
        }
        if (typeof data.requestId !== "string" || !data.requestId.trim()) {
            return null;
        }
        return {
            fileId,
            requestId: data.requestId,
            style: data.style,
            startedAt: Number(data.startedAt || 0)
        };
    } catch (error) {
        return null;
    }
}

export function getAnyPendingPictureIllustration(): PendingPictureIllustration | null {
    for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(pendingKeyPrefix)) {
            continue;
        }
        const fileId = Number(key.slice(pendingKeyPrefix.length));
        if (!Number.isFinite(fileId)) {
            continue;
        }
        const pending = getPendingPictureIllustration(fileId);
        if (pending) {
            return pending;
        }
    }
    return null;
}

export function clearPictureIllustrationPending(fileId: number): void {
    localStorage.removeItem(pendingKey(fileId));
}

export function getPictureIllustrationPendingRemainingMs(pending: PendingPictureIllustration, now = Date.now()): number {
    return Math.max(0, ILLUSTRATION_PENDING_TIMEOUT_MS - (now - pending.startedAt));
}

export function isPictureIllustrationMessageForPending(message: PictureIllustrationWsMessage): boolean {
    const pending = getPendingPictureIllustration(message.fileId);
    return Boolean(pending && pending.requestId === message.requestId);
}

function buildIllustrationWsUrl(): string {
    const httpBase = String(import.meta.env.VITE_APP_INTERFACE_URL || "");
    const wsBase = httpBase.replace(/^http/i, "ws").replace(/\/+$/, "");
    return `${wsBase}/picture/ws/picture-illustration-status`;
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

function parseWsMessage(raw: unknown): PictureIllustrationWsMessage | null {
    try {
        const data = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (!data || typeof data !== "object") {
            return null;
        }
        const message = data as Partial<PictureIllustrationWsMessage> & {
            pictureId?: number | string;
            pictureFileId?: number | string;
            id?: number | string;
            result?: string | { url?: string } | null;
        };
        const rawFileId = message.fileId ?? message.pictureId ?? message.pictureFileId ?? message.id;
        const fileId = typeof rawFileId === "number" ? rawFileId : Number(rawFileId);
        if (!Number.isFinite(fileId)) {
            return null;
        }
        if (message.status !== "SUCCESS" && message.status !== "GENERATING" && message.status !== "FAILED") {
            return null;
        }
        if (typeof message.requestId !== "string" || !message.requestId.trim()) {
            return null;
        }
        const result = typeof message.result === "string"
            ? message.result
            : message.result?.url ?? null;
        return {
            fileId,
            requestId: message.requestId,
            status: message.status,
            result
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

    socket = new WebSocket(buildIllustrationWsUrl());
    socket.onopen = handleSocketOpen;
    socket.onmessage = handleSocketMessage;
    socket.onclose = handleSocketClose;
    socket.onerror = () => {
    };
}

export function usePictureIllustrationSocket(onMessage: MessageListener, onOpen?: OpenListener) {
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
