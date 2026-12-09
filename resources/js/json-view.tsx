import { t } from './i18n';
import { useState } from 'react';

export function JsonView({ text }: { text: string }) {
    try {
        return <JsonNode value={JSON.parse(text) as unknown} />;
    } catch {
        return <pre className="rt-json-raw">{text}</pre>;
    }
}

function JsonNode({ value }: { value: unknown }) {
    if (Array.isArray(value)) {
        return <JsonBranch open="[" close="]" entries={value.map((item) => [undefined, item])} />;
    }
    if (isRecord(value)) {
        return <JsonBranch open="{" close="}" entries={Object.entries(value)} />;
    }

    const literal = typeof value !== 'string';

    return <span className={literal ? 'rt-json-literal' : 'rt-json-string'}>{JSON.stringify(value)}</span>;
}

function JsonBranch({ open, close, entries }: {
    open: string;
    close: string;
    entries: Array<[string | undefined, unknown]>;
}) {
    const [expanded, setExpanded] = useState(true);

    return (
        <div className={expanded ? 'rt-json-branch is-open' : 'rt-json-branch'}>
            <div className="rt-json-line">
                <button type="button" className="rt-json-toggle" aria-expanded={expanded}
                    aria-label={expanded ? t('Collapse') : t('Expand')} onClick={() => setExpanded(!expanded)} />
                <span>{open}</span>
                {expanded ? null : <span className="rt-json-fold"> … {close}</span>}
            </div>
            {expanded ? <>
                <ul>
                    {entries.map(([key, item], index) => <li key={key ?? index}>
                        {key !== undefined ? <><span className="rt-json-key">{JSON.stringify(key)}</span>: </> : null}
                        <JsonNode value={item} />
                        {index < entries.length - 1 ? ',' : null}
                    </li>)}
                </ul>
                <div>{close}</div>
            </> : null}
        </div>
    );
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
