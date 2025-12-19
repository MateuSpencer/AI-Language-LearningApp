/**
 * WordPopup - Displays word translation and pronunciation controls
 */
import React, { useEffect, useState } from 'react';
import { translateWord, getTTSLangCode } from '../services/api';
import './WordPopup.css';

interface WordPopupProps {
    word: string;
    sourceLang: string;
    targetLang: string;
    position: { x: number; y: number };
    onClose: () => void;
    onSeek?: (time: number) => void;
    wordTime?: number;
}

export const WordPopup: React.FC<WordPopupProps> = ({
    word,
    sourceLang,
    targetLang,
    position,
    onClose,
    onSeek,
    wordTime,
}) => {
    const [translation, setTranslation] = useState<string>('');
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchTranslation = async () => {
            setIsLoading(true);
            try {
                const result = await translateWord(word, sourceLang, targetLang);
                setTranslation(result.translation);
            } catch (error) {
                console.error('Translation error:', error);
                setTranslation('Translation failed');
            }
            setIsLoading(false);
        };

        fetchTranslation();
    }, [word, sourceLang, targetLang]);

    const handleSpeak = () => {
        const utterance = new SpeechSynthesisUtterance(word);
        utterance.lang = getTTSLangCode(sourceLang);
        utterance.rate = 0.8;
        speechSynthesis.speak(utterance);
    };

    const handleSeek = () => {
        if (onSeek && wordTime !== undefined) {
            onSeek(wordTime);
        }
    };

    // Close on Escape key
    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleEscape);
        return () => window.removeEventListener('keydown', handleEscape);
    }, [onClose]);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            const popup = document.querySelector('.word-popup');
            if (popup && !popup.contains(e.target as Node)) {
                onClose();
            }
        };
        // Delay to prevent immediate close
        const timeout = setTimeout(() => {
            document.addEventListener('click', handleClickOutside);
        }, 100);
        return () => {
            clearTimeout(timeout);
            document.removeEventListener('click', handleClickOutside);
        };
    }, [onClose]);

    return (
        <div
            className="word-popup"
            style={{
                left: position.x,
                top: position.y,
            }}
        >
            <button className="word-popup-close" onClick={onClose}>
                ×
            </button>

            <div className="word-popup-word">{word}</div>

            <div className="word-popup-translation">
                {isLoading ? (
                    <span className="loading-dots">Loading</span>
                ) : (
                    translation
                )}
            </div>

            <div className="word-popup-actions">
                <button className="word-popup-btn speak" onClick={handleSpeak}>
                    <span className="icon">🔊</span> Speak
                </button>

                {onSeek && wordTime !== undefined && (
                    <button className="word-popup-btn seek" onClick={handleSeek}>
                        <span className="icon">⏱️</span> Jump
                    </button>
                )}
            </div>
        </div>
    );
};

export default WordPopup;
