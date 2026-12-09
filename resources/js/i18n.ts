import indonesian from './rest_tester.id_ID.json';

export const locale = globalThis.document?.documentElement?.lang === 'id-ID' ? 'id-ID' : 'en-US';
const dictionary: Readonly<Record<string, string>> = indonesian;

export function translate(language: string, message: string, params: Record<string, string | number> = {}): string {
    const template = language === 'id-ID' && Object.hasOwn(dictionary, message) ? dictionary[message] : message;

    return template.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
        Object.hasOwn(params, key) ? String(params[key]) : placeholder);
}

export function t(message: string, params?: Record<string, string | number>): string {
    return translate(locale, message, params);
}
