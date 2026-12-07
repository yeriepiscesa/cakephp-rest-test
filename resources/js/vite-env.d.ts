/// <reference types="vite/client" />

declare module 'uikit' {
    interface NotificationHandle {
        close: () => void;
    }

    const UIkit: {
        notification(options: {
            message: string;
            status?: string;
            timeout?: number;
            pos?: string;
        }): NotificationHandle;
    };

    export default UIkit;
}
