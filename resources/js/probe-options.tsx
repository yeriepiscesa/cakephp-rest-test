import { ASSERTION_TYPES, type Assertion } from './assertions';
import type { Attachment, AttachmentGroup } from './attachments';

export function Assertions({ rows, onChange }: {
    rows: Assertion[];
    onChange: (rows: Assertion[]) => void;
}) {
    const update = (index: number, patch: Partial<Assertion>) =>
        onChange(rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));

    return <>
        {rows.map((row, index) => <fieldset key={index} className="uk-fieldset uk-margin-small-bottom">
            <legend className="rt-label">Assertion {index + 1}</legend>
            <select className="rt-field" aria-label={`Assertion ${index + 1} type`} value={row.type}
                onChange={(event) => update(index, { type: event.target.value as Assertion['type'] })}>
                {ASSERTION_TYPES.map((type) => <option key={type}>{type}</option>)}
            </select>
            {row.type !== 'statusEquals' && <input className="rt-field uk-margin-small-top" value={row.path}
                aria-label={`Assertion ${index + 1} JSON path`} placeholder="$.items[0].name"
                onChange={(event) => update(index, { path: event.target.value })} />}
            {row.type !== 'jsonPathExists' && <input className="rt-field uk-margin-small-top" value={row.expected}
                aria-label={`Assertion ${index + 1} expected value`}
                placeholder={row.type === 'statusEquals' ? '200' : 'Expected JSON value'}
                onChange={(event) => update(index, { expected: event.target.value })} />}
            <button type="button" className="rt-text-btn" onClick={() =>
                onChange(rows.filter((_, rowIndex) => rowIndex !== index))}>Remove assertion</button>
        </fieldset>)}
        <button type="button" className="rt-link" onClick={() =>
            onChange([...rows, { type: 'statusEquals', path: '', expected: '200' }])}>+ Add assertion</button>
    </>;
}

export function Attachments({ groups, disabled, onChange }: {
    groups: AttachmentGroup[];
    disabled: boolean;
    onChange: (groups: AttachmentGroup[]) => void;
}) {
    const updateGroup = (index: number, patch: Partial<AttachmentGroup>) =>
        onChange(groups.map((group, groupIndex) => groupIndex === index ? { ...group, ...patch } : group));

    return <fieldset className="uk-fieldset" disabled={disabled}>
        {disabled && <p className="rt-hint">Choose a method that sends a JSON body to attach files.</p>}
        {groups.map((group, groupIndex) => {
            const updateFile = (index: number, patch: Partial<Attachment>) => updateGroup(groupIndex, {
                files: group.files.map((file, fileIndex) => index === fileIndex ? { ...file, ...patch } : file),
            });

            return <fieldset key={groupIndex} className="uk-fieldset uk-margin-small-bottom">
                <legend className="rt-label">Attachment group {groupIndex + 1}</legend>
                <input className="rt-field" value={group.name} placeholder="JSON property name"
                    aria-label={`Attachment group ${groupIndex + 1} name`}
                    onChange={(event) => updateGroup(groupIndex, { name: event.target.value })} />
                {group.files.map((item, index) => {
                    const label = `Group ${groupIndex + 1} file ${index + 1}`;
                    return <div key={index} className="uk-margin-small-top">
                        <label className="rt-label">
                            <input type="checkbox" checked={item.enabled}
                                onChange={(event) => updateFile(index, { enabled: event.target.checked })} />
                            {' '}{label} enabled
                        </label>
                        <input type="file" className="rt-field" aria-label={label}
                            onChange={(event) => {
                                const file = event.target.files?.[0];
                                updateFile(index, { file, name: file?.name ?? item.name, needsReselect: !file });
                                event.target.value = '';
                            }} />
                        {item.name && <p className="rt-hint">
                            {item.name}{item.needsReselect ? ' · Select this file again before sending.' : ''}
                        </p>}
                        <input className="rt-field uk-margin-small-top" value={item.description}
                            aria-label={`${label} description`} placeholder="Description"
                            onChange={(event) => updateFile(index, { description: event.target.value })} />
                        <button type="button" className="rt-text-btn" onClick={() => updateGroup(groupIndex, {
                            files: group.files.filter((_, fileIndex) => fileIndex !== index),
                        })}>Remove file</button>
                    </div>;
                })}
                <div className="rt-row-actions">
                    <button type="button" className="rt-link" onClick={() => updateGroup(groupIndex, {
                        files: [...group.files, { name: '', description: '', enabled: true, needsReselect: false }],
                    })}>+ Add file</button>
                    <button type="button" className="rt-text-btn" onClick={() => onChange(
                        groups.filter((_, index) => index !== groupIndex))}>Remove group</button>
                </div>
            </fieldset>;
        })}
        <button type="button" className="rt-link" onClick={() =>
            onChange([...groups, { name: '', files: [] }])}>+ Add attachment group</button>
    </fieldset>;
}
