/**
 * useKeyboardShortcuts - Hook for video player keyboard controls
 */
import { useEffect, useCallback } from 'react';
import type { Subtitle } from '../services/api';

interface UseKeyboardShortcutsProps {
    videoRef: React.RefObject<HTMLVideoElement | null>;
    subtitles: Subtitle[];
    currentSubtitleIndex: number;
    isEnabled?: boolean;
}

export function useKeyboardShortcuts({
    videoRef,
    subtitles,
    currentSubtitleIndex,
    isEnabled = true,
}: UseKeyboardShortcutsProps) {
    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            if (!isEnabled || !videoRef.current) return;

            // Don't trigger shortcuts when typing in inputs
            const target = event.target as HTMLElement;
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

            const video = videoRef.current;

            switch (event.key.toLowerCase()) {
                case ' ': // Space - Play/Pause
                    event.preventDefault();
                    if (video.paused) {
                        video.play();
                    } else {
                        video.pause();
                    }
                    break;

                case 'a': // A - Previous subtitle
                    event.preventDefault();
                    if (currentSubtitleIndex > 0) {
                        const prevSubtitle = subtitles[currentSubtitleIndex - 1];
                        if (prevSubtitle) {
                            video.currentTime = prevSubtitle.start_time;
                        }
                    }
                    break;

                case 's': // S - Start of current subtitle
                    event.preventDefault();
                    if (currentSubtitleIndex >= 0 && subtitles[currentSubtitleIndex]) {
                        video.currentTime = subtitles[currentSubtitleIndex].start_time;
                    }
                    break;

                case 'd': // D - Next subtitle
                    event.preventDefault();
                    if (currentSubtitleIndex < subtitles.length - 1) {
                        const nextSubtitle = subtitles[currentSubtitleIndex + 1];
                        if (nextSubtitle) {
                            video.currentTime = nextSubtitle.start_time;
                        }
                    }
                    break;

                case 'arrowleft': // Left arrow - Rewind 5s
                    event.preventDefault();
                    video.currentTime = Math.max(0, video.currentTime - 5);
                    break;

                case 'arrowright': // Right arrow - Forward 5s
                    event.preventDefault();
                    video.currentTime = Math.min(video.duration, video.currentTime + 5);
                    break;
            }
        },
        [videoRef, subtitles, currentSubtitleIndex, isEnabled]
    );

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [handleKeyDown]);
}

export default useKeyboardShortcuts;
