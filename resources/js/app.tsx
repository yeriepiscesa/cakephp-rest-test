import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import UIkit from 'uikit';
import { applySessionHeaders, bootstrap, hostFetch } from './bootstrap';
import { JsonView } from './json-view';
import { idempotencyKey, prepareProbe, type FieldRow } from './request';
import 'uikit/dist/css/uikit.min.css';
import '../scss/tester.scss';

interface SentProbe {
    id: number;
    method: string;
    url: string;
    headers: Array<{ name: string; value: string }>;
    status: number;
    body: string;
    durationMs: number;
    size: number;
    at: string;
}

function emptyRow(): FieldRow {
    return { name: '', value: '', enabled: true };
}

function Composer() {
    const [method, setMethod] = useState('GET');
    const [url, setUrl] = useState('');
    const [query, setQuery] = useState<FieldRow[]>([]);
    const [headers, setHeaders] = useState<FieldRow[]>([emptyRow()]);
    const [payload, setPayload] = useState('');
    const [sending, setSending] = useState(false);
    const [alert, setAlert] = useState<string | null>(null);
    const [sent, setSent] = useState<SentProbe | null>(null);
    // shortcut: this visit only, R05 persists history
    const [history, setHistory] = useState<SentProbe[]>([]);
    const [panel, setPanel] = useState<'response' | 'request'>('response');
    const [side, setSide] = useState<'history' | 'cases' | 'debug'>('history');
    const [full, setFull] = useState(false);
    const nextId = useRef(1);
    const bodyless = method === 'GET' || method === 'DELETE';

    useEffect(() => {
        if (!full) return undefined;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setFull(false);
        };
        document.addEventListener('keydown', onKey);

        return () => document.removeEventListener('keydown', onKey);
    }, [full]);

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setAlert(null);
        let prepared;
        try {
            prepared = prepareProbe({ method, url, query, headers, payload });
        } catch (error) {
            notify(error instanceof Error ? error.message : 'Could not build the request.');
            return;
        }
        const notice = UIkit.notification({
            message: 'Sending…', status: 'primary', timeout: 0, pos: 'bottom-right',
        });
        setSending(true);
        const started = performance.now();
        try {
            const sentHeaders = applySessionHeaders(new Headers(prepared.init.headers));
            const response = await hostFetch(prepared.path, { ...prepared.init, headers: sentHeaders });
            const body = await response.text();
            const recorded: Array<{ name: string; value: string }> = [];
            sentHeaders.forEach((value, name) => recorded.push({ name, value }));
            const probe: SentProbe = {
                id: nextId.current,
                method: prepared.method,
                url: prepared.path,
                headers: recorded,
                status: response.status,
                body,
                durationMs: Math.round(performance.now() - started),
                size: new TextEncoder().encode(body).length,
                at: new Date().toISOString(),
            };
            nextId.current += 1;
            setSent(probe);
            setHistory((current) => [probe, ...current]);
            setPanel('response');
        } catch (error) {
            notify(error instanceof Error ? error.message : 'The request failed.');
        } finally {
            notice.close();
            setSending(false);
        }
    }

    function notify(message: string) {
        setAlert(message);
        UIkit.notification({ message, status: 'danger', timeout: 5000, pos: 'bottom-right' });
    }

    async function copyBody() {
        if (!sent) return;
        try {
            await navigator.clipboard.writeText(displayBody(sent.body));
        } catch {
            notify('Could not copy the response.');
        }
    }

    return (
        <>
            <div className="rt-top">
                <h1>RESTful API Tester</h1>
                <nav className="rt-nav" aria-label="Host navigation">
                    <a href={bootstrap.urls.admin}>Back to admin</a>
                    <a href={bootstrap.urls.logout}>Log out</a>
                </nav>
            </div>
            <div className="rt-session">
                <span className="rt-badge">DEBUG SESSION</span>
                <span className="rt-session-active">Active: {bootstrap.identity.displayName}</span>
                <input readOnly aria-label="Search user to switch session" placeholder="Search user to switch session..."
                    title="Session switching is not available." />
            </div>
            <div className="rt-columns">
                <form onSubmit={onSubmit} aria-label="Request composer">
                    <div className="rt-pair">
                        <div>
                            <label className="rt-label" htmlFor="rest-tester-method">HTTP Method</label>
                            <select id="rest-tester-method" className="rt-field" value={method}
                                onChange={(event) => setMethod(event.target.value)}>
                                {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((item) =>
                                    <option key={item}>{item}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="rt-label" htmlFor="rest-tester-url">Relative URL</label>
                            <input id="rest-tester-url" className="rt-field" value={url} required
                                placeholder="/api/example" onChange={(event) => setUrl(event.target.value)} />
                        </div>
                    </div>
                    <Accordion title="Query Parameters">
                        <Rows legend="Query" rows={query} onChange={setQuery} addLabel="ADD PARAMETER" />
                    </Accordion>
                    <Accordion title="Custom Headers" initialOpen>
                        <p className="rt-note">Global headers (X-CSRF-Token, X-AppName) are always sent. Rows below merge or override per request.</p>
                        <Rows legend="Headers" rows={headers} onChange={setHeaders} addLabel="ADD HEADER"
                            placeholders={['Key', 'Value']}>
                            <button type="button" className="rt-key" onClick={() => setHeaders((current) =>
                                withIdempotencyKey(current, idempotencyKey()))}>
                                GENERATE IDEMPOTENCY KEY
                            </button>
                        </Rows>
                    </Accordion>
                    <Accordion title="Assertions">
                        <p className="rt-muted">Assertions are not available yet.</p>
                    </Accordion>
                    <Accordion title="File Attachments">
                        <p className="rt-muted">File attachments are not available yet.</p>
                    </Accordion>
                    <div className="uk-margin-top">
                        <label className="rt-label" htmlFor="rest-tester-payload">JSON Payload</label>
                        <LineEditor id="rest-tester-payload" value={payload} disabled={bodyless}
                            onChange={setPayload} />
                        {bodyless ? <p className="rt-hint">GET and DELETE send no body.</p> : null}
                    </div>
                    <p className="rt-alert" role="alert">{alert}</p>
                    <button id="rest-tester-send" className="rt-send" disabled={sending}>
                        {sending ? 'SENDING…' : 'SEND REQUEST'}
                    </button>
                    <section className={full ? 'rt-result is-full' : 'rt-result'} aria-label="Result">
                        <div className="rt-tabs" role="tablist">
                            <button type="button" role="tab" aria-selected={panel === 'response'}
                                className={panel === 'response' ? 'is-active' : undefined}
                                onClick={() => setPanel('response')}>RESPONSE</button>
                            <button type="button" role="tab" aria-selected={panel === 'request'}
                                className={panel === 'request' ? 'is-active' : undefined}
                                onClick={() => setPanel('request')}>REQUEST</button>
                            <button type="button" className="rt-ghost" onClick={() => setFull((open) => !open)}>
                                {full ? 'CLOSE' : 'FULLSCREEN'}
                            </button>
                        </div>
                        {sent ? <>
                            <p className="rt-status-line" id="rest-tester-status">
                                <span className={sent.status < 400 ? 'rt-status is-ok' : 'rt-status is-bad'}>
                                    {statusLabel(sent.status)}
                                </span>
                                <span>{sent.durationMs} ms · {formatSize(sent.size)}</span>
                            </p>
                            {panel === 'response' ? <div className="rt-body" id="rest-tester-body">
                                <JsonView text={sent.body} />
                                <button type="button" className="rt-copy" onClick={() => void copyBody()}
                                    aria-label="Copy response">Copy</button>
                            </div> : <div id="rest-tester-request">
                                <p><code>{sent.method} {sent.url}</code></p>
                                <pre className="rt-body">{sent.headers.map((header) =>
                                    `${header.name}: ${header.value}`).join('\n')}</pre>
                            </div>}
                        </> : <p className="rt-empty">No request sent.</p>}
                    </section>
                </form>
                <aside aria-label="History">
                    <div className="rt-tabs" role="tablist">
                        <button type="button" role="tab" aria-selected={side === 'history'}
                            className={side === 'history' ? 'is-active' : undefined}
                            onClick={() => setSide('history')}>HISTORY</button>
                        <button type="button" role="tab" aria-selected={side === 'cases'}
                            className={side === 'cases' ? 'is-active' : undefined}
                            onClick={() => setSide('cases')}>SAVED CASES</button>
                        <button type="button" role="tab" aria-selected={side === 'debug'}
                            className={side === 'debug' ? 'is-active' : undefined}
                            onClick={() => setSide('debug')}>DEBUGKIT LOGGER</button>
                    </div>
                    {side === 'history' ? <>
                        <div className="rt-history-head">
                            <span className="rt-muted">Recent requests</span>
                            <button type="button" className="rt-ghost" disabled={history.length === 0}
                                onClick={() => setHistory([])}>CLEAR HISTORY</button>
                        </div>
                        {history.length === 0 ? <p className="rt-empty">No requests yet.</p> : <ul className="rt-history">
                            {history.map((item) => <li key={item.id} className="rt-history-item">
                                <div>
                                    <strong>{item.method} {item.url}</strong>
                                    <p className="rt-meta">Request: {item.method} {item.url}</p>
                                    <p className="rt-meta">{statusLabel(item.status)} · {item.durationMs} ms · {formatSize(item.size)}</p>
                                    <p className="rt-meta">{bootstrap.identity.displayName}</p>
                                    <p className="rt-meta">{item.at}</p>
                                </div>
                                <button type="button" className="rt-delete" onClick={() => setHistory((current) =>
                                    current.filter((entry) => entry.id !== item.id))}>DELETE</button>
                            </li>)}
                        </ul>}
                    </> : <p className="rt-empty">
                        {side === 'cases' ? 'Saved cases are not available yet.' : 'DebugKit logging is not available yet.'}
                    </p>}
                </aside>
            </div>
        </>
    );
}

function Accordion({ title, children, initialOpen = false }: {
    title: string;
    children: ReactNode;
    initialOpen?: boolean;
}) {
    const [open, setOpen] = useState(initialOpen);

    return (
        <div className={open ? 'rt-accordion is-open' : 'rt-accordion'}>
            <button type="button" className="rt-accordion-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
                <span>{title}</span>
                <span className="rt-chevron" aria-hidden="true" />
            </button>
            {open ? <div className="rt-accordion-body">{children}</div> : null}
        </div>
    );
}

function LineEditor({ id, value, disabled, onChange }: {
    id: string;
    value: string;
    disabled: boolean;
    onChange: (value: string) => void;
}) {
    const area = useRef<HTMLTextAreaElement>(null);
    const gutter = useRef<HTMLDivElement>(null);
    const lines = Math.max(1, value.split('\n').length);

    return (
        <div className={disabled ? 'rt-editor is-disabled' : 'rt-editor'}>
            <div className="rt-gutter" ref={gutter} aria-hidden="true">
                {Array.from({ length: lines }, (_, index) => <div key={index}>{index + 1}</div>)}
            </div>
            <textarea id={id} ref={area} value={value} disabled={disabled} spellCheck={false}
                onChange={(event) => onChange(event.target.value)}
                onScroll={() => {
                    if (gutter.current && area.current) gutter.current.scrollTop = area.current.scrollTop;
                }} />
        </div>
    );
}

function Rows({ legend, rows, onChange, addLabel, placeholders, children }: {
    legend: string;
    rows: FieldRow[];
    onChange: (rows: FieldRow[]) => void;
    addLabel: string;
    placeholders?: [string, string];
    children?: ReactNode;
}) {
    const update = (index: number, patch: Partial<FieldRow>) => onChange(rows.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row));

    return <>
        {rows.map((row, index) =>
            <div key={index} className="rt-row">
                <input type="checkbox" checked={row.enabled} aria-label={`${legend} row ${index + 1} enabled`}
                    onChange={(event) => update(index, { enabled: event.target.checked })} />
                <input className="rt-field" aria-label={`${legend} row ${index + 1} name`} value={row.name}
                    placeholder={placeholders?.[0]}
                    onChange={(event) => update(index, { name: event.target.value })} />
                <input className="rt-field" aria-label={`${legend} row ${index + 1} value`} value={row.value}
                    placeholder={placeholders?.[1]}
                    onChange={(event) => update(index, { value: event.target.value })} />
                <button type="button" className="rt-text-btn" onClick={() => onChange(rows.filter((_, rowIndex) =>
                    rowIndex !== index))}>REMOVE</button>
            </div>)}
        <div className="rt-row-actions">
            <button type="button" className="rt-link" onClick={() => onChange([...rows, emptyRow()])}>+ {addLabel}</button>
            {children}
        </div>
    </>;
}

function withIdempotencyKey(rows: FieldRow[], key: string): FieldRow[] {
    let used = false;
    const next = rows.map((row) => {
        if (row.name.toLowerCase() !== 'idempotency-key') return row;
        if (used) return { ...row, enabled: false };
        used = true;

        return { name: 'Idempotency-Key', value: key, enabled: true };
    });

    return used ? next : [...next, { name: 'Idempotency-Key', value: key, enabled: true }];
}

function displayBody(body: string): string {
    try {
        return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
        return body;
    }
}

function statusLabel(status: number): string {
    const names: Record<number, string> = {
        200: '200 OK', 201: '201 Created', 204: '204 No Content', 400: '400 Bad Request',
        401: '401 Unauthorized', 403: '403 Forbidden', 404: '404 Not Found', 422: '422 Unprocessable',
        500: '500 Server Error',
    };

    return names[status] ?? String(status);
}

function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;

    return `${(bytes / 1024).toFixed(1)} KB`;
}

const root = document.getElementById('rest-tester');
if (root) createRoot(root).render(<Composer />);
