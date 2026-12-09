import { locale, t } from './i18n';
import { useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import UIkit from 'uikit';
import { applySessionHeaders, bootstrap, hostFetch } from './bootstrap';
import { Inspector, type SentProbe } from './inspector';
import { evaluateAssertions, type Assertion } from './assertions';
import { mergeAttachments, type AttachmentGroup } from './attachments';
import { History, SavedCases, type ChangeLibrary } from './library';
import { Assertions, Attachments } from './probe-options';
import { addHistory, emptyLibrary, parseLibrary, recordHistory, serializeLibrary,
    type Library, type RequestDraft } from './storage';
import { METHODS, idempotencyKey, prepareProbe, type FieldRow } from './request';
import 'uikit/dist/css/uikit.min.css';
import '../scss/tester.scss';

function emptyRow(): FieldRow {
    return { name: '', value: '', enabled: true };
}

const storageKey = `rest-tester-library-${encodeURIComponent(bootstrap.identity.id)}`;

function readLibrary(): Library {
    const stored = localStorage.getItem(storageKey);

    return stored === null ? emptyLibrary() : parseLibrary(stored);
}

function Composer() {
    const [method, setMethod] = useState('GET');
    const [url, setUrl] = useState('');
    const [query, setQuery] = useState<FieldRow[]>([]);
    const [headers, setHeaders] = useState<FieldRow[]>([emptyRow()]);
    const [payload, setPayload] = useState('');
    const [assertions, setAssertions] = useState<Assertion[]>([]);
    const [attachments, setAttachments] = useState<AttachmentGroup[]>([]);
    const [results, setResults] = useState<ReturnType<typeof evaluateAssertions>>([]);
    const [sending, setSending] = useState(false);
    const [initial] = useState(() => {
        try {
            return { library: readLibrary(), error: null };
        } catch {
            return { library: emptyLibrary(), error: t('Could not read the browser library.') };
        }
    });
    const [alert, setAlert] = useState<string | null>(initial.error);
    const [sent, setSent] = useState<SentProbe | null>(null);
    const [library, setLibrary] = useState(initial.library);
    const [panel, setPanel] = useState<'response' | 'request'>('response');
    const [side, setSide] = useState<'history' | 'cases' | 'debug'>('history');
    const [debugKitId, setDebugKitId] = useState<string | null>(null);
    const nextId = useRef(1);
    const pending = useRef(false);
    const bodyless = method === 'GET' || method === 'DELETE';
    const draft = { method, url, query, headers, payload, assertions, attachments };

    const changeLibrary: ChangeLibrary = (update) => {
        try {
            const current = readLibrary();
            const changed = update(current);
            if (changed === current) return false;
            const serialized = serializeLibrary(changed);
            localStorage.setItem(storageKey, serialized);
            setLibrary(changed);

            return true;
        } catch (error) {
            notify(error instanceof Error && error.name !== 'QuotaExceededError' && error.name !== 'SecurityError'
                ? error.message : 'Could not write to browser storage.');

            return false;
        }
    };

    function loadDraft(saved: RequestDraft) {
        setMethod(saved.method);
        setUrl(saved.url);
        setQuery(saved.query);
        setHeaders(saved.headers);
        setPayload(saved.payload);
        setAssertions(saved.assertions);
        setAttachments(saved.attachments);
        setAlert(null);
    }

    async function send(input: RequestDraft) {
        if (pending.current) return;
        pending.current = true;
        setAlert(null);
        const notice = UIkit.notification({
            message: t('Sending…'), status: 'primary', timeout: 0, pos: 'bottom-right',
        });
        setSending(true);
        try {
            const data = input.method === 'GET' || input.method === 'DELETE'
                ? input.payload : await mergeAttachments(input.payload, input.attachments);
            const prepared = prepareProbe({ ...input, payload: data });
            const started = performance.now();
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
                requestBody: typeof prepared.init.body === 'string' ? prepared.init.body : '',
                status: response.status,
                contentType: response.headers.get('Content-Type') ?? '',
                body,
                durationMs: Math.round(performance.now() - started),
                size: new TextEncoder().encode(body).length,
                at: new Date().toISOString(),
            };
            nextId.current += 1;
            setSent(probe);
            const requestId = response.headers.get('X-DEBUGKIT-ID');
            setDebugKitId(requestId && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestId)
                ? requestId : null);
            setResults(evaluateAssertions(input.assertions, probe.status, body));
            changeLibrary((current) => ({
                ...current, history: addHistory(current.history, recordHistory(probe, input, bootstrap.identity)),
            }));
            setPanel('response');
        } catch (error) {
            notify(error instanceof Error ? error.message : 'The request failed.');
        } finally {
            notice.close();
            pending.current = false;
            setSending(false);
        }
    }

    function notify(message: string) {
        const localized = t(message);
        setAlert(localized);
        const text = document.createElement('span');
        text.textContent = localized;
        UIkit.notification({ message: text.innerHTML, status: 'danger', timeout: 5000, pos: 'bottom-right' });
    }

    return (
        <>
            <div className="rt-top">
                <h1>{t('RESTful API Tester')}</h1>
                <nav className="rt-nav" aria-label={t('Host navigation')}>
                    <a href={bootstrap.urls.admin}>{t('Back to admin')}</a>
                    <a href={bootstrap.urls.logout}>{t('Log out')}</a>
                </nav>
            </div>
            <div className="rt-session">
                <span className="rt-session-active">{t('Current user: {name}', {
                    name: bootstrap.identity.displayName,
                })}</span>
                <nav className="rt-nav uk-margin-auto-left" aria-label={t('Language')}>
                    <a href="?_locale=en_US" lang="en" aria-current={locale === 'en-US' ? 'true' : undefined}>English</a>
                    <a href="?_locale=id_ID" lang="id" aria-current={locale === 'id-ID' ? 'true' : undefined}>Indonesia</a>
                </nav>
            </div>
            <div className="rt-columns">
                <form onSubmit={(event) => {
                    event.preventDefault();
                    void send(draft);
                }} aria-label={t('Request composer')}>
                    <div className="rt-pair">
                        <div>
                            <label className="rt-label" htmlFor="rest-tester-method">{t('HTTP Method')}</label>
                            <select id="rest-tester-method" className="rt-field" value={method}
                                onChange={(event) => setMethod(event.target.value)}>
                                {METHODS.map((item) =>
                                    <option key={item}>{item}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="rt-label" htmlFor="rest-tester-url">{t('Relative URL')}</label>
                            <input id="rest-tester-url" className="rt-field" value={url} required
                                placeholder="/api/example" onChange={(event) => setUrl(event.target.value)} />
                        </div>
                    </div>
                    <Accordion title={t('Query Parameters')}>
                        <Rows legend={t('Query')} rows={query} onChange={setQuery} addLabel={t('ADD PARAMETER')} />
                    </Accordion>
                    <Accordion title={t('Custom Headers')} initialOpen>
                        <p className="rt-note">{t('Global headers (X-CSRF-Token, X-AppName) are always sent. Rows below merge or override per request.')}</p>
                        <Rows legend={t('Headers')} rows={headers} onChange={setHeaders} addLabel={t('ADD HEADER')}
                            placeholders={[t('Key'), t('Value')]}>
                            <button type="button" className="rt-key" onClick={() => setHeaders((current) =>
                                withIdempotencyKey(current, idempotencyKey()))}>
                                {t('GENERATE IDEMPOTENCY KEY')}
                            </button>
                        </Rows>
                    </Accordion>
                    <Accordion title={t('Assertions')}>
                        <Assertions rows={assertions} onChange={setAssertions} />
                    </Accordion>
                    <Accordion title={t('File Attachments')}>
                        <Attachments groups={attachments} disabled={bodyless} onChange={setAttachments} />
                    </Accordion>
                    <div className="uk-margin-top">
                        <label className="rt-label" htmlFor="rest-tester-payload">{t('JSON Payload')}</label>
                        <LineEditor id="rest-tester-payload" value={payload} disabled={bodyless}
                            onChange={setPayload} />
                        {bodyless ? <p className="rt-hint">{t('GET and DELETE send no body.')}</p> : null}
                    </div>
                    <p className="rt-alert" role="alert">{alert}</p>
                    <button id="rest-tester-send" className="rt-send" disabled={sending}>
                        {sending ? t('SENDING…') : t('SEND REQUEST')}
                    </button>
                    {results.length > 0 && <div className="uk-margin-small-top" role="status">
                        <strong>{t('Assertions · {passed}/{total} passed', {
                            passed: results.filter((result) => result.passed).length, total: results.length,
                        })}</strong>
                        <ul className="uk-list uk-margin-small-top">
                            {results.map((result, index) => <li key={index}>
                                {result.passed ? t('PASS') : t('FAIL')} · {result.label}
                            </li>)}
                        </ul>
                    </div>}
                    <Inspector sent={sent} panel={panel} onPanelChange={setPanel} />
                </form>
                <aside aria-label={t('Request library')}>
                    <div className="rt-tabs" role="tablist">
                        <button type="button" role="tab" aria-selected={side === 'history'}
                            className={side === 'history' ? 'is-active' : undefined}
                            onClick={() => setSide('history')}>{t('HISTORY')}</button>
                        <button type="button" role="tab" aria-selected={side === 'cases'}
                            className={side === 'cases' ? 'is-active' : undefined}
                            onClick={() => setSide('cases')}>{t('SAVED CASES')}</button>
                        {bootstrap.debugKitRequestUrl && <button type="button" role="tab" aria-selected={side === 'debug'}
                            className={side === 'debug' ? 'is-active' : undefined}
                            onClick={() => setSide('debug')}>{t('DEBUGKIT LOGGER')}</button>}
                    </div>
                    {side === 'history' && <History items={library.history} change={changeLibrary} onLoad={(item) => {
                        loadDraft(item.draft);
                        setSent({ ...item, id: nextId.current++ });
                        setResults([]);
                        setPanel('response');
                    }} />}
                    {side === 'cases' && <SavedCases library={library} draft={draft} sending={sending}
                        change={changeLibrary} onLoad={loadDraft} onRun={(saved) => void send(saved)} onError={notify} />}
                    {side === 'debug' && bootstrap.debugKitRequestUrl && <p className="rt-empty">
                        {debugKitId ? <a href={bootstrap.debugKitRequestUrl.replace('__request_id__', debugKitId)}
                            target="_blank" rel="noopener noreferrer">{t('Open request in DebugKit')}</a>
                            : t('No DebugKit record for the latest probe.')}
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
                <input type="checkbox" checked={row.enabled} aria-label={t('{section} row {number} enabled', { section: legend, number: index + 1 })}
                    onChange={(event) => update(index, { enabled: event.target.checked })} />
                <input className="rt-field" aria-label={t('{section} row {number} name', { section: legend, number: index + 1 })} value={row.name}
                    placeholder={placeholders?.[0]}
                    onChange={(event) => update(index, { name: event.target.value })} />
                <input className="rt-field" aria-label={t('{section} row {number} value', { section: legend, number: index + 1 })} value={row.value}
                    placeholder={placeholders?.[1]}
                    onChange={(event) => update(index, { value: event.target.value })} />
                <button type="button" className="rt-text-btn" onClick={() => onChange(rows.filter((_, rowIndex) =>
                    rowIndex !== index))}>{t('REMOVE')}</button>
            </div>)}
        <div className="rt-row-actions">
            <button type="button" className="rt-link" onClick={() => onChange([...rows, emptyRow()])}>+ {addLabel}</button>
            {children}
        </div>
    </>;
}

function withIdempotencyKey(rows: FieldRow[], key: string): FieldRow[] {
    const next = rows.filter((row) => row.name.trim().toLowerCase() !== 'idempotency-key');

    return [...next, { name: 'Idempotency-Key', value: key, enabled: true }];
}

const root = document.getElementById('rest-tester');
if (root) createRoot(root).render(<Composer />);
