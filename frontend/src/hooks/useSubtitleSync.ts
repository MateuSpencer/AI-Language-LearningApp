/**
 * useSubtitleSync - Hook for syncing video time with subtitles
 */
import { useState, useEffect, useCallback } from 'react';
import type { Subtitle } from '../services/api';

interface UseSubtitleSyncProps {
    videoRef: React.RefObject<HTMLVideoElement | null>;
    subtitles: Subtitle[];
}

interface SubtitleSyncResult {
    currentSubtitle: Subtitle | null;
    currentSubtitleIndex: number;
    currentTime: number;
}

export function useSubtitleSync({
    videoRef,
    subtitles,
}: UseSubtitleSyncProps): SubtitleSyncResult {
    const [currentSubtitle, setCurrentSubtitle] = useState<Subtitle | null>(null);
    const [currentSubtitleIndex, setCurrentSubtitleIndex] = useState<number>(-1);
    const [currentTime, setCurrentTime] = useState<number>(0);

    const findCurrentSubtitle = useCallback(
        (time: number) => {
            for (let i = 0; i < subtitles.length; i++) {
                const subtitle = subtitles[i];
                if (time >= subtitle.start_time && time <= subtitle.end_time) {
                    return { subtitle, index: i };
                }
            }
            return { subtitle: null, index: -1 };
        },
        [subtitles]
    );

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        const handleTimeUpdate = () => {
            const time = video.currentTime;
            setCurrentTime(time);

            const { subtitle, index } = findCurrentSubtitle(time);
            if (index !== currentSubtitleIndex) {
                setCurrentSubtitle(subtitle);
                setCurrentSubtitleIndex(index);
            }
        };

        video.addEventListener('timeupdate', handleTimeUpdate);
        return () => {
            video.removeEventListener('timeupdate', handleTimeUpdate);
        };
    }, [videoRef, findCurrentSubtitle, currentSubtitleIndex]);

    return {
        currentSubtitle,
        currentSubtitleIndex,
        currentTime,
    };
}

export default useSubtitleSync;
