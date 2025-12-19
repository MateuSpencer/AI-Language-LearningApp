export { };

declare global {
    interface Window {
        electron?: {
            selectVideoFile: () => Promise<string | null>;
            getVideoPath: (projectId: string) => Promise<string | null>;
        };
    }
}
