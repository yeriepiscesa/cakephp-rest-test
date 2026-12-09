import { t } from './i18n';

export const ASSERTION_TYPES = ['statusEquals', 'jsonPathExists', 'jsonPathEquals'] as const;

export interface Assertion {
    type: (typeof ASSERTION_TYPES)[number];
    path: string;
    expected: string;
}

// Paths select one value using property names and array indexes.
export function pathSegments(path: string): string[] | undefined {
    const value = path.trim();
    if (value === '$') return [];
    if (!/^(?:\$?(?:\.[\w-]+|\[\d+\])+|[\w-]+(?:\.[\w-]+|\[\d+\])*)$/.test(value)) return;

    return value.match(/[\w-]+/g) ?? [];
}

function equalJson(left: unknown, right: unknown): boolean {
    if (left === right) return true;
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
    if (Array.isArray(left) !== Array.isArray(right)) return false;
    const leftObject = left as Record<string, unknown>;
    const rightObject = right as Record<string, unknown>;
    const keys = Object.keys(leftObject);

    return keys.length === Object.keys(rightObject).length &&
        keys.every((key) => Object.hasOwn(rightObject, key) && equalJson(leftObject[key], rightObject[key]));
}

export function evaluateAssertions(assertions: Assertion[], status: number, body: string) {
    let json: unknown;
    try {
        json = JSON.parse(body);
    } catch {
        json = undefined;
    }

    return assertions.map(({ type, path, expected }) => {
        if (type === 'statusEquals') {
            return { label: t('Status equals {expected}', { expected }), passed: /^\d{3}$/.test(expected.trim()) && status === Number(expected) };
        }

        const label = type === 'jsonPathExists' ? t('{path} exists', { path }) : t('{path} equals expected JSON', { path });
        const segments = pathSegments(path);
        let actual = json;
        for (const key of segments ?? []) {
            const object = actual as Record<string, unknown> | null | undefined;
            actual = object && typeof object === 'object' && Object.hasOwn(object, key) ? object[key] : undefined;
        }
        if (!segments || actual === undefined) return { label, passed: false };
        if (type === 'jsonPathExists') return { label, passed: true };
        try {
            return { label, passed: equalJson(actual, JSON.parse(expected)) };
        } catch {
            return { label, passed: false };
        }
    });
}
