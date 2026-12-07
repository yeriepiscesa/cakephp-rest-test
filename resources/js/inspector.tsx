import { useRef, useState } from 'react';
import { JsonView } from './json-view';
import { HTML_EXCERPT_LENGTH, htmlPreviewDocument, responseFormat } from './response-preview';

export interface SentProbe {
    id: number;
    method: string;
    url: string;
    headers: Array<{ name: string; value: string }>;
    requestBody: string;
    status: number;
    contentType: string;
    body: string;
    durationMs: number;
    size: number;
    at: string;
}

type Panel = 'response' | 'request';

export function Inspector({ sent, panel, onPanelChange }: {
    sent: SentProbe | null;
    panel: Panel;
    onPanelChange: (panel: Panel) => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [full, setFull] = useState(false);
    const [previewFor, setPreviewFor] = useState<number | null>(null);
    const [copyFeedback, setCopyFeedback] = useState<{ id: number; panel: Panel; message: string } | null>(null);
    const response = panel === 'response';
    const preview = sent !== null && previewFor === sent.id;
    const requestHeaders = sent?.headers.map(({ name, value }) => `${name}: ${value}`).join('\n') ?? '';

    async function copy() {
        if (!sent) return;
        const text = response ? sent.body : [
            `${sent.method} ${sent.url}`,
            requestHeaders,
            ...(sent.requestBody ? ['', sent.requestBody] : []),
        ].join('\n');
        try {
            await navigator.clipboard.writeText(text);
            setCopyFeedback({ id: sent.id, panel, message: response ? 'Response copied.' : 'Request copied.' });
        } catch {
            setCopyFeedback({ id: sent.id, panel, message: 'Could not copy to the clipboard.' });
        }
    }

    const content = <>
        <div className="rt-tabs" role="group" aria-label="Inspector view">
            <button type="button" aria-pressed={response} className={response ? 'is-active' : undefined}
                onClick={() => onPanelChange('response')}>Response</button>
            <button type="button" aria-pressed={!response} className={!response ? 'is-active' : undefined}
                onClick={() => onPanelChange('request')}>Request</button>
            <button type="button" className="rt-ghost" disabled={!sent || (response && sent.body === '')}
                onClick={() => void copy()}>{response ? 'Copy response' : 'Copy request'}</button>
        </div>
        <div role="status" className="rt-copy-feedback">
            {copyFeedback && copyFeedback.id === sent?.id && copyFeedback.panel === panel ? copyFeedback.message : null}
        </div>
        {sent ? <>
            <p className="rt-status-line" id="rest-tester-status">
                <span className={sent.status < 400 ? 'rt-status is-ok' : 'rt-status is-bad'}>{statusLabel(sent.status)}</span>
                <span>{sent.durationMs} ms · {formatSize(sent.size)}</span>
            </p>
            {response ? <div id="rest-tester-body">
                <ResponseBody sent={sent} preview={preview} onPreviewChange={(show) => setPreviewFor(show ? sent.id : null)} />
            </div> : <div id="rest-tester-request">
                <p><code>{sent.method} {sent.url}</code></p>
                <pre className="rt-body">{requestHeaders}</pre>
                {sent.requestBody && <pre className="rt-body uk-margin-small-top">{sent.requestBody}</pre>}
            </div>}
        </> : <p className="rt-empty">No request sent.</p>}
    </>;

    return (
        <section className="rt-result" aria-label="Result inspector">
            <button type="button" className="rt-fullscreen" aria-haspopup="dialog" onClick={() => {
                dialog.current?.showModal();
                setFull(true);
            }}>Fullscreen</button>
            {!full && content}
            <dialog ref={dialog} className="rt-inspector-dialog" aria-label="Fullscreen result inspector"
                onClose={() => setFull(false)}>
                <button type="button" className="rt-fullscreen" autoFocus
                    onClick={() => dialog.current?.close()}>Close fullscreen</button>
                {full && content}
            </dialog>
        </section>
    );
}

function ResponseBody({ sent, preview, onPreviewChange }: {
    sent: SentProbe;
    preview: boolean;
    onPreviewChange: (show: boolean) => void;
}) {
    const format = responseFormat(sent.contentType);
    if (sent.body === '') return <p className="rt-empty">No response body.</p>;
    if (format === 'json') return <div className="rt-body"><JsonView key={sent.id} text={sent.body} /></div>;
    if (format === 'text') return <pre className="rt-body">{sent.body}</pre>;

    return <>
        <div className="rt-tabs" role="group" aria-label="HTML view">
            <button type="button" aria-pressed={!preview} className={!preview ? 'is-active' : undefined}
                onClick={() => onPreviewChange(false)}>Source</button>
            <button type="button" aria-pressed={preview} className={preview ? 'is-active' : undefined}
                onClick={() => onPreviewChange(true)}>Preview</button>
        </div>
        {sent.body.length > HTML_EXCERPT_LENGTH && <p className="rt-hint">Showing an excerpt. Copy response for the full body.</p>}
        {preview ? <iframe className="rt-html-preview" title="HTML response preview" sandbox=""
            srcDoc={htmlPreviewDocument(sent.body)} /> : <pre className="rt-body">{sent.body.slice(0, HTML_EXCERPT_LENGTH)}</pre>}
    </>;
}

export function statusLabel(status: number): string {
    const names: Record<number, string> = {
        200: '200 OK', 201: '201 Created', 204: '204 No Content', 400: '400 Bad Request',
        401: '401 Unauthorized', 403: '403 Forbidden', 404: '404 Not Found', 422: '422 Unprocessable',
        500: '500 Server Error',
    };

    return names[status] ?? String(status);
}

export function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;

    return `${(bytes / 1024).toFixed(1)} KB`;
}
