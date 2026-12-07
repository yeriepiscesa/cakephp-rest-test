// shortcut: render an excerpt for large HTML, use a virtualized source view if full in-page inspection is needed
export const HTML_EXCERPT_LENGTH = 65_536;

export function responseFormat(contentType: string): 'html' | 'json' | 'text' {
    const type = contentType.split(';', 1)[0].trim().toLowerCase();
    if (type === 'text/html' || type === 'application/xhtml+xml') return 'html';
    if (type === '' || type === 'application/json' || type.endsWith('+json')) return 'json';

    return 'text';
}

export function htmlPreviewDocument(html: string): string {
    const policy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

    return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${policy}">${html.slice(0, HTML_EXCERPT_LENGTH)}`;
}
