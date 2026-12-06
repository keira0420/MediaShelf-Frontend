import { onBeforeUnmount, onMounted } from "vue";

export type BookIllustrationStatus = "SUCCESS" | "GENERATING" | "FAILED";

export interface ImageGenerationVO {
    model: string;
    url: string;
    responseFormat: string;
}

export interface BookIllustrationWsMessage {
    bookId: number;
    requestId: string;
    status: BookIllustrationStatus;
    result: ImageGenerationVO | null;
}

export interface PendingBookIllustration {
    bookId: number;
    requestId: string;
    description: string;
    startedAt: number;
}

type MessageListener = (message: BookIllustrationWsMessage) => void;
type OpenListener = (isReconnect: boolean) => void;

const pendingKeyPrefix = "book-illustration-generating:";
export const ILLUSTRATION_PENDING_TIMEOUT_MS = 5 * 60 * 1000;
const messageListeners = new Set<MessageListener>();
const openListeners = new Set<OpenListener>();

let socket: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempts = 0;
let shouldKeepAlive = false;
let connectedOnce = false;

function pendingKey(bookId: number): string {
    return `${pendingKeyPrefix}${bookId}`;
}

export function createIllustrationRequestId(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function markBookIllustrationPending(bookId: number, requestId: string, description: string): void {
    localStorage.setItem(pendingKey(bookId), JSON.stringify({
        bookId,
        requestId,
        description,
        startedAt: Date.now()
    }));
}

export function getPendingBookIllustration(bookId: number): PendingBookIllustration | null {
    const raw = localStorage.getItem(pendingKey(bookId));
    if (!raw) {
        return null;
    }
    try {
        const data = JSON.parse(raw) as Partial<PendingBookIllustration>;
        if (data.bookId !== bookId || typeof data.description !== "string" || !data.description.trim()) {
            return null;
        }
        if (typeof data.requestId !== "string" || !data.requestId.trim()) {
            return null;
        }
        return {
            bookId,
            requestId: data.requestId,
            description: data.description,
            startedAt: Number(data.startedAt || 0)
        };
    } catch (error) {
        return null;
    }
}

export function clearBookIllustrationPending(bookId: number): void {
    localStorage.removeItem(pendingKey(bookId));
}

export function getBookIllustrationPendingRemainingMs(pending: PendingBookIllustration, now = Date.now()): number {
    return Math.max(0, ILLUSTRATION_PENDING_TIMEOUT_MS - (now - pending.startedAt));
}

export function isBookIllustrationMessageForPending(message: BookIllustrationWsMessage): boolean {
    const pending = getPendingBookIllustration(message.bookId);
    return Boolean(pending && pending.requestId === message.requestId);
}

function buildIllustrationWsUrl(): string {
    const httpBase = String(import.meta.env.VITE_APP_INTERFACE_URL || "");
    const wsBase = httpBase.replace(/^http/i, "ws").replace(/\/+$/, "");
    return `${wsBase}/book/ws/book-illustration-status`;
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

function parseWsMessage(raw: unknown): BookIllustrationWsMessage | null {
    try {
        const data = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (!data || typeof data !== "object") {
            return null;
        }
        const message = data as Partial<BookIllustrationWsMessage>;
        if (typeof message.bookId !== "number") {
            return null;
        }
        if (typeof message.requestId !== "string" || !message.requestId.trim()) {
            return null;
        }
        if (message.status !== "SUCCESS" && message.status !== "GENERATING" && message.status !== "FAILED") {
            return null;
        }
        return {
            bookId: message.bookId,
            requestId: message.requestId,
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

    socket = new WebSocket(buildIllustrationWsUrl());
    socket.onopen = handleSocketOpen;
    socket.onmessage = handleSocketMessage;
    socket.onclose = handleSocketClose;
    socket.onerror = () => {
    };
}

export function useBookIllustrationSocket(onMessage: MessageListener, onOpen?: OpenListener) {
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
