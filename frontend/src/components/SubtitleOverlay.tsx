/**
 * SubtitleOverlay - Interactive subtitle display with clickable words
 * Both languages in one minimalist box, translation smaller and greyer
 */
import React, { useState } from 'react';
import type { Subtitle, Word } from '../services/api';
import { getTTSLangCode } from '../services/api';
import { WordPopup } from './WordPopup';
import './SubtitleOverlay.css';

interface SubtitleSettings {
    fontSize: number;
    translationSize: number;
    textColor: string;
    translationColor: string;
    backgroundColor: string;
    backgroundOpacity: number;
    maxWidth: number;
    verticalPosition: number;
    backgroundBlur: number;
}

interface SubtitleOverlayProps {
    subtitle: Subtitle | null;
    learningLang: string;
    nativeLang: string;
    onSeek?: (time: number) => void;
    settings?: SubtitleSettings;
}

const DEFAULT_SETTINGS: SubtitleSettings = {
    fontSize: 28,
    translationSize: 18,
    textColor: '#ffffff',
    translationColor: '#a0a0a0',
    backgroundColor: '#000000',
    backgroundOpacity: 0.5,
    maxWidth: 80,
    verticalPosition: 80,
    backgroundBlur: 4,
};

export const SubtitleOverlay: React.FC<SubtitleOverlayProps> = ({
    subtitle,
    learningLang,
    nativeLang,
    onSeek,
    settings = DEFAULT_SETTINGS,
}) => {
    const [selectedWord, setSelectedWord] = useState<{
        word: string;
        position: { x: number; y: number };
        time?: number;
    } | null>(null);

    const handleWordClick = (e: React.MouseEvent, word: Word) => {
        e.stopPropagation();

        const rect = (e.target as HTMLElement).getBoundingClientRect();
        setSelectedWord({
            word: word.text.replace(/[.,!?;:'"]/g, ''), // Remove punctuation
            position: {
                x: rect.left + rect.width / 2,
                y: rect.top,
            },
            time: word.start,
        });

        // Speak the word
        const utterance = new SpeechSynthesisUtterance(word.text);
        utterance.lang = getTTSLangCode(learningLang);
        utterance.rate = 0.8;
        speechSynthesis.speak(utterance);
    };

    const handleWordSeek = (time: number) => {
        if (onSeek) {
            onSeek(time);
        }
        setSelectedWord(null);
    };

    if (!subtitle) {
        return <div className="subtitle-overlay empty" />;
    }

    // Convert hex color + opacity to rgba
    const hexToRgba = (hex: string, opacity: number) => {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    };

    const containerStyle: React.CSSProperties = {
        backgroundColor: hexToRgba(settings.backgroundColor, settings.backgroundOpacity),
        maxWidth: `${settings.maxWidth}%`,
        bottom: `${settings.verticalPosition}px`,
        backdropFilter: `blur(${settings.backgroundBlur}px)`,
    };

    const learningStyle: React.CSSProperties = {
        fontSize: `${settings.fontSize}px`,
        color: settings.textColor,
    };

    const translationStyle: React.CSSProperties = {
        fontSize: `${settings.translationSize}px`,
        color: settings.translationColor,
    };

    return (
        <div className="subtitle-overlay" style={containerStyle}>
            <div className="subtitle-content">
                <div className="subtitle-learning" style={learningStyle}>
                    {subtitle.words.map((word, index) => (
                        <span
                            key={`${subtitle.id}-${index}`}
                            className="subtitle-word"
                            onClick={(e) => handleWordClick(e, word)}
                        >
                            {word.text}
                            {index < subtitle.words.length - 1 && ' '}
                        </span>
                    ))}
                </div>

                <div className="subtitle-translation" style={translationStyle}>
                    {subtitle.translation}
                </div>
            </div>

            {selectedWord && (
                <WordPopup
                    word={selectedWord.word}
                    sourceLang={learningLang}
                    targetLang={nativeLang}
                    position={selectedWord.position}
                    onClose={() => setSelectedWord(null)}
                    onSeek={handleWordSeek}
                    wordTime={selectedWord.time}
                />
            )}
        </div>
    );
};

export default SubtitleOverlay;
