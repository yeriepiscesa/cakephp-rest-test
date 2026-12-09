import { t } from './i18n';

export interface Attachment {
    name: string;
    description: string;
    enabled: boolean;
    needsReselect: boolean;
    file?: File;
}

export interface AttachmentGroup {
    name: string;
    files: Attachment[];
}

function readFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reader.onabort = () => reject(new Error('Could not read the selected file.'));
        reader.readAsDataURL(file);
    });
}

export async function mergeAttachments(payload: string, groups: AttachmentGroup[], read = readFile): Promise<string> {
    const active = groups.filter((group) => group.files.some((file) => file.enabled));
    if (active.length === 0) return payload;

    let body;
    try {
        body = JSON.parse(payload.trim() || '{}');
    } catch {
        throw new Error('Payload is not valid JSON.');
    }
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        throw new Error('Attachments require a JSON object payload.');
    }
    const names = new Set<string>();
    for (const group of active) {
        const name = group.name.trim();
        if (!name || names.has(name)) throw new Error('Enter a unique name for each attachment group.');
        if (Object.hasOwn(body, name) && !Array.isArray(body[name])) {
            throw new Error(t('Attachment group "{name}" requires an array in the JSON payload.', { name }));
        }
        if (group.files.some((file) => file.enabled && !file.file)) {
            throw new Error('Select a file for each enabled attachment.');
        }
        names.add(name);
    }
    const entries = await Promise.all(active.map(async (group) => {
        const name = group.name.trim();
        const files = await Promise.all(group.files.filter((file) => file.enabled).map(async (item) => ({
            name: item.name,
            description: item.description,
            file: await read(item.file!),
        })));

        return [name, [...(Object.hasOwn(body, name) ? body[name] : []), ...files]] as const;
    }));

    return JSON.stringify({ ...body, ...Object.fromEntries(entries) });
}
