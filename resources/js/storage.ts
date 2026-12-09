import { ASSERTION_TYPES, pathSegments, type Assertion } from './assertions';
import type { AttachmentGroup } from './attachments';
import type { SentProbe } from './inspector';
import { METHODS, mergeUrl, type FieldRow, type ProbeInput } from './request';

export interface RequestDraft extends ProbeInput {
    assertions: Assertion[];
    attachments: AttachmentGroup[];
}

export interface SavedCase {
    name: string;
    draft: RequestDraft;
}

export interface HistoryEntry extends Omit<SentProbe, 'id'> {
    id: string;
    draft: RequestDraft;
    user: { id: string; displayName: string };
}

export interface Library {
    version: 1;
    cases: SavedCase[];
    history: HistoryEntry[];
}

export const HISTORY_LIMIT = 50;
export const BODY_LIMIT = 8192;
const REDACTED = '[redacted]';
const TRUNCATED = '[JSON body omitted: storage limit exceeded]';
const OPAQUE = '[Body omitted: invalid or non-JSON content]';

export function emptyLibrary(): Library {
    return { version: 1, cases: [], history: [] };
}

function secretName(name: string): boolean {
    return /password|passwd|token|authorization|cookie|csrf|secret|apikey|credential|^pwd$/i
        .test(name.replace(/[^a-z0-9]/gi, ''));
}

function safeText(value: string): string {
    const assignments = value.matchAll(/(?:^|[?&\s;])([\w-]+)\s*[:=]/g);

    return /data:[^\s,"'<>]*,|\b(?:bearer|basic)\s+[\w+/=.-]+/i.test(value) ||
        Array.from(assignments).some(([, name]) => secretName(name)) ? REDACTED : value;
}

function safeJson(value: unknown, depth = 0): unknown {
    if (depth >= 48) return REDACTED;
    if (Array.isArray(value)) return value.map((item) => safeJson(item, depth + 1));
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([name, item]) => [
            safeText(name), secretName(name) ? REDACTED : safeJson(item, depth + 1),
        ]));
    }
    if (typeof value === 'string') {
        if (/^\s*[{\[]/.test(value)) {
            try {
                return JSON.stringify(safeJson(JSON.parse(value), depth + 1));
            } catch {
                return REDACTED;
            }
        }

        return safeText(value);
    }

    return value;
}

function safeBody(body: string, excerpt = false): string {
    if (!body.trim()) return '';
    if (body === TRUNCATED || body === OPAQUE) return body;
    try {
        const value = safeJson(JSON.parse(body));
        const safe = JSON.stringify(value);
        if (safe.length <= BODY_LIMIT) return safe;
        if (!excerpt || !value || typeof value !== 'object') return TRUNCATED;

        const entries = [];
        let remaining = BODY_LIMIT - 64;
        for (const [name, item] of Object.entries(value)) {
            remaining -= JSON.stringify(name).length + JSON.stringify(item).length + 2;
            if (remaining < 0) break;
            entries.push([name, item]);
        }

        return JSON.stringify({ excerpt: Array.isArray(value) ? entries.map(([, item]) => item) :
            Object.fromEntries(entries), truncated: true });
    } catch {
        return OPAQUE;
    }
}

function safeUrl(url: string): string {
    const relative = mergeUrl(url, []);
    const separator = relative.indexOf('?');
    if (separator === -1) return relative;
    const search = new URLSearchParams();
    new URLSearchParams(relative.slice(separator + 1)).forEach((value, name) => {
        search.append(safeText(name), secretName(name) ? REDACTED : safeText(value));
    });

    return `${relative.slice(0, separator)}?${search}`;
}

function safeRows(rows: FieldRow[]): FieldRow[] {
    return rows.map(({ name, value, enabled }) => {
        const safe = secretName(name) ? REDACTED : safeText(value);
        return { name: safeText(name), value: safe, enabled: enabled && safe !== REDACTED };
    });
}

export function sanitizeDraft(draft: RequestDraft): RequestDraft {
    return {
        method: draft.method,
        url: safeUrl(draft.url),
        query: safeRows(draft.query),
        headers: safeRows(draft.headers),
        payload: safeBody(draft.payload),
        assertions: draft.assertions.map(({ type, path, expected }) => ({
            type,
            path: safeText(path),
            expected: type === 'jsonPathEquals' && (pathSegments(path) ?? []).some(secretName)
                ? JSON.stringify(REDACTED)
                : type === 'jsonPathEquals' ? safeBody(expected) : safeText(expected),
        })),
        attachments: draft.attachments.map(({ name, files }) => ({
            name: safeText(name),
            files: files.map((item) => ({
                name: safeText(item.name),
                description: safeText(item.description),
                enabled: item.enabled,
                needsReselect: true,
            })),
        })),
    };
}

export function recordHistory(probe: SentProbe, draft: RequestDraft, user: HistoryEntry['user']): HistoryEntry {
    return sanitizeHistory({ ...probe, id: crypto.randomUUID(), draft, user });
}

function sanitizeHistory(entry: HistoryEntry): HistoryEntry {
    return {
        id: safeText(entry.id),
        draft: sanitizeDraft(entry.draft),
        method: entry.method,
        url: safeUrl(entry.url),
        headers: entry.headers.map(({ name, value }) => ({
            name: safeText(name), value: secretName(name) ? REDACTED : safeText(value),
        })),
        requestBody: safeBody(entry.requestBody, true),
        status: entry.status,
        contentType: safeText(entry.contentType),
        body: safeBody(entry.body, true),
        durationMs: entry.durationMs,
        size: entry.size,
        at: safeText(entry.at),
        user: { id: safeText(entry.user.id), displayName: safeText(entry.user.displayName) },
    };
}

export function addHistory(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
    return [entry, ...history].slice(0, HISTORY_LIMIT);
}

export function caseName(name: string): string {
    return safeText(name.trim());
}

export function mergeCases(current: SavedCase[], incoming: SavedCase[], overwrite: boolean): SavedCase[] {
    const cases = new Map(current.map((item) => [item.name, item]));
    for (const item of incoming) {
        if (overwrite || !cases.has(item.name)) cases.set(item.name, item);
    }

    return [...cases.values()];
}

export function mergeHistory(current: HistoryEntry[], incoming: HistoryEntry[]): HistoryEntry[] {
    const entries = new Map(current.map((item) => [item.id, item]));
    for (const item of incoming) {
        if (!entries.has(item.id)) entries.set(item.id, item);
    }

    return [...entries.values()].sort((left, right) => Date.parse(right.at) - Date.parse(left.at)).slice(0, HISTORY_LIMIT);
}

function object(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function strings(value: Record<string, unknown>, fields: string[]): boolean {
    return fields.every((field) => typeof value[field] === 'string');
}

function method(value: unknown): boolean {
    return typeof value === 'string' && (METHODS as readonly string[]).includes(value);
}

function draftShape(value: unknown): value is RequestDraft {
    if (!object(value) || !method(value.method) || !strings(value, ['url', 'payload'])) return false;
    const row = (item: unknown) => object(item) && strings(item, ['name', 'value']) && typeof item.enabled === 'boolean';

    return Array.isArray(value.query) && value.query.every(row) &&
        Array.isArray(value.headers) && value.headers.every(row) &&
        Array.isArray(value.assertions) && value.assertions.every((item: unknown) =>
            object(item) && strings(item, ['type', 'path', 'expected']) &&
            (ASSERTION_TYPES as readonly unknown[]).includes(item.type)) &&
        Array.isArray(value.attachments) && value.attachments.every((group: unknown) =>
            object(group) && typeof group.name === 'string' && Array.isArray(group.files) &&
            group.files.every((item: unknown) => object(item) && strings(item, ['name', 'description']) &&
                typeof item.enabled === 'boolean'));
}

function historyShape(value: unknown): value is HistoryEntry {
    return object(value) && method(value.method) &&
        strings(value, ['id', 'url', 'requestBody', 'contentType', 'body', 'at']) &&
        value.id !== '' && Number.isFinite(Date.parse(String(value.at))) &&
        Array.isArray(value.headers) &&
        value.headers.every((header: unknown) => object(header) && strings(header, ['name', 'value'])) &&
        ['status', 'durationMs', 'size'].every((key) => Number.isFinite(value[key])) &&
        draftShape(value.draft) && object(value.user) && strings(value.user, ['id', 'displayName']);
}

export function parseLibrary(text: string): Library {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        throw new Error('The library file is not valid JSON.');
    }
    if (!object(value) || value.version !== 1) throw new Error('Only RestTester library version 1 is supported.');
    if (!Array.isArray(value.cases) || !Array.isArray(value.history) ||
        !value.cases.every((item: unknown) => object(item) && typeof item.name === 'string' &&
            caseName(item.name) !== '' && draftShape(item.draft)) || !value.history.every(historyShape)) {
        throw new Error('The library contains invalid cases or history.');
    }

    return sanitizeLibrary(value as unknown as Library);
}

function sanitizeLibrary(library: Library): Library {
    return {
        version: 1,
        cases: mergeCases([], library.cases.map(({ name, draft }) => ({
            name: caseName(name), draft: sanitizeDraft(draft),
        })), true),
        history: mergeHistory([], library.history.map(sanitizeHistory)),
    };
}

export function serializeLibrary(library: Library): string {
    return JSON.stringify(sanitizeLibrary(library));
}
