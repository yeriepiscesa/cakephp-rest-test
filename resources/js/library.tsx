import { t, locale } from './i18n';
import { useRef, useState, type ChangeEvent } from 'react';
import { formatSize, statusLabel } from './inspector';
import { caseName, mergeCases, mergeHistory, parseLibrary, sanitizeDraft, serializeLibrary,
    type HistoryEntry, type Library, type RequestDraft } from './storage';

export type ChangeLibrary = (update: (current: Library) => Library) => boolean;

const PAGE_SIZE = 10;

export function History({ items, change, onLoad }: {
    items: HistoryEntry[];
    change: ChangeLibrary;
    onLoad: (item: HistoryEntry) => void;
}) {
    const [page, setPage] = useState(0);
    const lastPage = Math.max(0, Math.ceil(items.length / PAGE_SIZE) - 1);
    const currentPage = Math.min(page, lastPage);

    return <>
        <div className="rt-history-head">
            <span className="rt-muted">{t('Recent requests')}</span>
            <button type="button" className="rt-ghost" disabled={items.length === 0} onClick={() => {
                if (window.confirm(t('Clear all request history?')) && change((library) => ({ ...library, history: [] }))) {
                    setPage(0);
                }
            }}>{t('Clear history')}</button>
        </div>
        {items.length === 0 ? <p className="rt-empty">{t('No requests yet.')}</p> : <ul className="rt-history">
            {items.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((item) =>
                <li key={item.id} className="rt-history-item">
                    <div>
                        <strong>{item.method} {item.url}</strong>
                        <p className="rt-meta">{statusLabel(item.status)} · {item.durationMs} ms · {formatSize(item.size)}</p>
                        <p className="rt-meta">{item.user.displayName}</p>
                        <time className="rt-meta" dateTime={item.at}>{new Date(item.at).toLocaleString(locale)}</time>
                    </div>
                    <div className="rt-row-actions">
                        <button type="button" className="rt-link" onClick={() => onLoad(item)}>{t('Load')}</button>
                        <button type="button" className="rt-delete" onClick={() => change((library) => ({
                            ...library, history: library.history.filter((entry) => entry.id !== item.id),
                        }))}>{t('Delete')}</button>
                    </div>
                </li>)}
        </ul>}
        {lastPage > 0 && <nav className="rt-row-actions uk-margin-small-top" aria-label={t('History pages')}>
            <button type="button" className="rt-link" disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}>{t('Previous')}</button>
            <span className="rt-meta">{t('Page {current} of {total}', { current: currentPage + 1, total: lastPage + 1 })}</span>
            <button type="button" className="rt-link" disabled={currentPage === lastPage}
                onClick={() => setPage(currentPage + 1)}>{t('Next')}</button>
        </nav>}
    </>;
}

export function SavedCases({ library, draft, sending, change, onLoad, onRun, onError }: {
    library: Library;
    draft: RequestDraft;
    sending: boolean;
    change: ChangeLibrary;
    onLoad: (draft: RequestDraft) => void;
    onRun: (draft: RequestDraft) => void;
    onError: (message: string) => void;
}) {
    const [name, setName] = useState('');
    const [message, setMessage] = useState('');
    const input = useRef<HTMLInputElement>(null);

    function save() {
        setMessage('');
        if (change((current) => {
            const item = { name: caseName(name), draft: sanitizeDraft(draft) };
            if (current.cases.some((entry) => entry.name === item.name) &&
                !window.confirm(t('Overwrite case "{name}"?', { name: item.name }))) return current;

            return { ...current, cases: mergeCases(current.cases, [item], true) };
        })) {
            setName(caseName(name));
            setMessage(t('Case saved.'));
        }
    }

    async function importFile(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setMessage('');
        try {
            const incoming = parseLibrary(await file.text());
            const saved = change((current) => {
                const names = new Set(current.cases.map((item) => item.name));
                const conflict = incoming.cases.some((item) => names.has(item.name));
                const overwrite = conflict && window.confirm(t('Replace saved cases with matching names? Cancel keeps your existing cases.'));
                return {
                    version: 1,
                    cases: mergeCases(current.cases, incoming.cases, overwrite),
                    history: mergeHistory(current.history, incoming.history),
                };
            });
            if (saved) setMessage(t('Library imported.'));
        } catch (error) {
            onError(error instanceof Error ? error.message : t('Could not read the library file.'));
        }
    }

    function exportFile() {
        const url = URL.createObjectURL(new Blob([serializeLibrary(library)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'rest-tester-v1.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
    }

    return <>
        <label className="rt-label uk-margin-small-top" htmlFor="rest-tester-case-name">{t('Case name')}</label>
        <input id="rest-tester-case-name" className="rt-field" value={name}
            onChange={(event) => setName(event.target.value)} />
        <p className="rt-hint">{t('Saved cases redact secrets and require you to select files again.')}</p>
        <div className="rt-row-actions">
            <button type="button" className="rt-link" disabled={!name.trim() || !draft.url.trim()}
                onClick={save}>{t('Save case')}</button>
            <button type="button" className="rt-link" disabled={library.cases.length === 0} onClick={() => {
                if (window.confirm(t('Clear all saved cases?')) && change((current) => ({ ...current, cases: [] }))) {
                    setMessage(t('Cases cleared.'));
                }
            }}>{t('Clear cases')}</button>
            <button type="button" className="rt-link" onClick={exportFile}>{t('Export library')}</button>
            <button type="button" className="rt-link" onClick={() => input.current?.click()}>{t('Import library')}</button>
            <input ref={input} type="file" aria-label={t('Library file')} accept=".json,application/json" hidden
                onChange={(event) => void importFile(event)} />
        </div>
        <p className="rt-meta" role="status">{message}</p>
        {library.cases.length === 0 ? <p className="rt-empty">{t('No saved cases.')}</p> : <ul className="rt-history">
            {library.cases.map((item) => <li key={item.name} className="rt-history-item">
                <div>
                    <strong>{item.name}</strong>
                    <p className="rt-meta">{item.draft.method} {item.draft.url}</p>
                </div>
                <div className="rt-row-actions">
                    <button type="button" className="rt-link" onClick={() => {
                        onLoad(item.draft);
                        setName(item.name);
                        setMessage(t('Case loaded.'));
                    }}>{t('Load')}</button>
                    <button type="button" className="rt-link" disabled={sending}
                        onClick={() => onRun(item.draft)}>{t('Run')}</button>
                    <button type="button" className="rt-delete" onClick={() => change((current) => ({
                        ...current, cases: current.cases.filter((entry) => entry.name !== item.name),
                    }))}>{t('Delete')}</button>
                </div>
            </li>)}
        </ul>}
    </>;
}
