export interface Bootstrap {
    csrfToken: string;
    identity: { id: string; displayName: string };
    appName: string | null;
    locale: string;
    enabled: boolean;
    urls: { admin: string; logout: string };
}

export const bootstrap: Bootstrap = JSON.parse(
    document.getElementById('rest-tester-bootstrap')!.textContent!,
);

export function hostFetch(path: string, options: RequestInit = {}): Promise<Response> {
    if (!path.startsWith('/') || path.startsWith('//') || /[\u0000-\u0020\\]/.test(path)) {
        throw new Error('Use a relative same-origin URL.');
    }
    const headers = new Headers(options.headers);
    headers.set('X-CSRF-Token', bootstrap.csrfToken);
    if (bootstrap.appName) headers.set('X-AppName', bootstrap.appName);
    return fetch(path, { ...options, credentials: 'same-origin', headers });
}
