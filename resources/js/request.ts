export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

export type Method = (typeof METHODS)[number];

export interface FieldRow {
    name: string;
    value: string;
    enabled: boolean;
}

export interface ProbeInput {
    method: string;
    url: string;
    query: FieldRow[];
    headers: FieldRow[];
    payload: string;
}

export interface PreparedProbe {
    method: Method;
    path: string;
    init: RequestInit;
}

const BODYLESS: ReadonlySet<string> = new Set(['GET', 'DELETE']);

export function idempotencyKey(): string {
    return crypto.randomUUID();
}

export function prepareProbe(input: ProbeInput): PreparedProbe {
    const method = input.method.toUpperCase();
    if (!isMethod(method)) throw new Error('Choose GET, POST, PUT, PATCH, or DELETE.');
    const path = mergeUrl(input.url, input.query);
    const headers = mergeHeaders(input.headers);
    const init: RequestInit = { method, headers };
    if (!BODYLESS.has(method)) {
        const payload = input.payload.trim();
        if (payload !== '') {
            try {
                JSON.parse(payload);
            } catch {
                throw new Error('Payload is not valid JSON.');
            }
            headers.set('Content-Type', 'application/json');
            init.body = payload;
        }
    }

    return { method, path, init };
}

export function mergeUrl(url: string, query: FieldRow[]): string {
    const target = url.trim();
    assertRelative(target);
    const hash = target.indexOf('#');
    const withoutHash = hash === -1 ? target : target.slice(0, hash);
    const queryAt = withoutHash.indexOf('?');
    const path = queryAt === -1 ? withoutHash : withoutHash.slice(0, queryAt);
    const params = new URLSearchParams(queryAt === -1 ? '' : withoutHash.slice(queryAt + 1));
    for (const row of query) {
        if (!row.enabled || row.name.trim() === '') continue;
        params.append(row.name, row.value);
    }
    const search = params.toString();
    const merged = search === '' ? path : `${path}?${search}`;
    assertRelative(merged);

    return merged;
}

export function mergeHeaders(rows: FieldRow[]): Headers {
    const headers = new Headers();
    for (const row of rows) {
        if (!row.enabled || row.name.trim() === '') continue;
        try {
            headers.set(row.name.trim(), row.value);
        } catch {
            throw new Error('Enter a valid header name.');
        }
    }

    return headers;
}

function assertRelative(path: string): void {
    if (!path.startsWith('/') || path.startsWith('//') || /[\u0000-\u0020\\]/.test(path)) {
        throw new Error('Use a relative same-origin URL.');
    }
}

function isMethod(method: string): method is Method {
    return (METHODS as readonly string[]).includes(method);
}
