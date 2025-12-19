/**
 * TextReader - Interlinear text display for text learning
 * Original text followed by smaller grey translation for each line
 */
import React, { useState, useEffect } from 'react';
import type { ProjectWithSubtitles, Word } from '../services/api';
import { addTranslation, SUPPORTED_LANGUAGES, getLanguageName, getTTSLangCode } from '../services/api';
import { WordPopup } from './WordPopup';
import './TextReader.css';

interface TextReaderProps {
    project: ProjectWithSubtitles;
    onBack: () => void;
    onLanguageChange?: (lang: string) => void;
}

interface TextSettings {
    fontSize: number;
    translationSize: number;
    textColor: string;
    translationColor: string;
    lineSpacing: number;
}

const DEFAULT_TEXT_SETTINGS: TextSettings = {
    fontSize: 22,
    translationSize: 16,
    textColor: '#ffffff',
    translationColor: '#888888',
    lineSpacing: 1.6,
};

export const TextReader: React.FC<TextReaderProps> = ({ project, onBack, onLanguageChange }) => {
    const [selectedWord, setSelectedWord] = useState<{
        word: string;
        position: { x: number; y: number };
    } | null>(null);
    const [showSettings, setShowSettings] = useState(false);
    const [settings, setSettings] = useState<TextSettings>(DEFAULT_TEXT_SETTINGS);
    const [currentLang, setCurrentLang] = useState(project.current_language || 'en');
    const [isAddingLang, setIsAddingLang] = useState(false);
    const [newLangToAdd, setNewLangToAdd] = useState('');
    const [pendingLangs, setPendingLangs] = useState<string[]>([]);

    // Poll for pending translations
    useEffect(() => {
        if (pendingLangs.length === 0) return;

        const interval = setInterval(() => {
            const nowReady = pendingLangs.filter(lang =>
                project.available_languages.includes(lang)
            );
            if (nowReady.length > 0) {
                setPendingLangs(prev => prev.filter(l => !nowReady.includes(l)));
            }
        }, 3000);

        return () => clearInterval(interval);
    }, [pendingLangs, project.available_languages]);

    // Load settings from localStorage
    useEffect(() => {
        const saved = localStorage.getItem('textReaderSettings');
        if (saved) {
            try {
                setSettings({ ...DEFAULT_TEXT_SETTINGS, ...JSON.parse(saved) });
            } catch (e) {
                console.error('Failed to load text reader settings');
            }
        }
    }, []);

    // Save settings to localStorage
    useEffect(() => {
        localStorage.setItem('textReaderSettings', JSON.stringify(settings));
    }, [settings]);

    const handleWordClick = (e: React.MouseEvent, word: Word) => {
        e.stopPropagation();

        const rect = (e.target as HTMLElement).getBoundingClientRect();
        setSelectedWord({
            word: word.text.replace(/[.,!?;:'"]/g, ''),
            position: {
                x: rect.left + rect.width / 2,
                y: rect.top,
            },
        });

        // Speak the word using the SOURCE language of the text
        const utterance = new SpeechSynthesisUtterance(word.text);
        utterance.lang = getTTSLangCode(project.source_lang);
        utterance.rate = 0.8;
        speechSynthesis.speak(utterance);
    };

    const subtitleData = project.subtitle_data || [];

    return (
        <div className="text-reader-container" onClick={() => setSelectedWord(null)}>
            <header className="text-reader-header">
                <button className="back-btn" onClick={onBack}>
                    <span>←</span> Back
                </button>
                <h1 className="text-title">{project.title}</h1>
                <div className="header-right">
                    <div className="language-badge">
                        <span className="lang-learning">{project.source_lang.toUpperCase()}</span>
                        <span className="lang-arrow">→</span>
                        <span className="lang-native">{currentLang.toUpperCase()}</span>
                    </div>
                    <button
                        className="settings-btn"
                        onClick={() => setShowSettings(!showSettings)}
                        title="Settings"
                    >
                        ⚙️
                    </button>
                </div>
            </header>

            <main className="text-reader-content">
                {subtitleData.map((line) => (
                    <div key={line.id} className="text-line-block">
                        <div
                            className="text-original"
                            style={{
                                fontSize: `${settings.fontSize}px`,
                                color: settings.textColor,
                                lineHeight: settings.lineSpacing,
                            }}
                        >
                            {line.words.map((word, index) => (
                                <span
                                    key={`${line.id}-${index}`}
                                    className="text-word"
                                    onClick={(e) => handleWordClick(e, word)}
                                >
                                    {word.text}
                                    {index < line.words.length - 1 && ' '}
                                </span>
                            ))}
                        </div>
                        <div
                            className="text-translation"
                            style={{
                                fontSize: `${settings.translationSize}px`,
                                color: settings.translationColor,
                            }}
                        >
                            {line.translation}
                        </div>
                    </div>
                ))}
            </main>

            {/* Settings Panel */}
            {showSettings && (
                <div className="text-settings-panel" onClick={(e) => e.stopPropagation()}>
                    <h3>Reading Settings</h3>

                    <div className="setting-row">
                        <label>Text Size</label>
                        <input
                            type="range"
                            min="16"
                            max="36"
                            value={settings.fontSize}
                            onChange={(e) => setSettings({
                                ...settings,
                                fontSize: parseInt(e.target.value)
                            })}
                        />
                        <span>{settings.fontSize}px</span>
                    </div>

                    <div className="setting-row">
                        <label>Translation Size</label>
                        <input
                            type="range"
                            min="12"
                            max="28"
                            value={settings.translationSize}
                            onChange={(e) => setSettings({
                                ...settings,
                                translationSize: parseInt(e.target.value)
                            })}
                        />
                        <span>{settings.translationSize}px</span>
                    </div>

                    <div className="setting-row">
                        <label>Text Color</label>
                        <input
                            type="color"
                            value={settings.textColor}
                            onChange={(e) => setSettings({
                                ...settings,
                                textColor: e.target.value
                            })}
                        />
                    </div>

                    <div className="setting-row">
                        <label>Translation Color</label>
                        <input
                            type="color"
                            value={settings.translationColor}
                            onChange={(e) => setSettings({
                                ...settings,
                                translationColor: e.target.value
                            })}
                        />
                    </div>

                    <div className="setting-row">
                        <label>Line Spacing</label>
                        <input
                            type="range"
                            min="1.2"
                            max="2.5"
                            step="0.1"
                            value={settings.lineSpacing}
                            onChange={(e) => setSettings({
                                ...settings,
                                lineSpacing: parseFloat(e.target.value)
                            })}
                        />
                        <span>{settings.lineSpacing}</span>
                    </div>

                    {/* Language Section */}
                    <div className="settings-divider"></div>
                    <h4>Translation Languages</h4>

                    {/* Available Languages List */}
                    <div className="language-list">
                        {project.available_languages.map(lang => (
                            <div
                                key={lang}
                                className={`language-item ${currentLang === lang ? 'active' : ''}`}
                                onClick={() => {
                                    setCurrentLang(lang);
                                    if (onLanguageChange) {
                                        onLanguageChange(lang);
                                    }
                                }}
                            >
                                <span className="lang-status ready">✓</span>
                                <span className="lang-name">{getLanguageName(lang)}</span>
                                {currentLang === lang && <span className="lang-current">Active</span>}
                            </div>
                        ))}

                        {/* Pending Languages */}
                        {pendingLangs.map(lang => (
                            <div key={lang} className="language-item pending">
                                <span className="lang-status processing">⏳</span>
                                <span className="lang-name">{getLanguageName(lang)}</span>
                                <span className="lang-processing">Processing...</span>
                            </div>
                        ))}
                    </div>

                    {!isAddingLang ? (
                        <button
                            className="add-lang-btn"
                            onClick={() => setIsAddingLang(true)}
                        >
                            + Add New Translation
                        </button>
                    ) : (
                        <div className="add-lang-form">
                            <select
                                value={newLangToAdd}
                                onChange={(e) => setNewLangToAdd(e.target.value)}
                                className="language-select"
                            >
                                <option value="">Select language...</option>
                                {SUPPORTED_LANGUAGES
                                    .filter(l =>
                                        !project.available_languages.includes(l.code) &&
                                        !pendingLangs.includes(l.code) &&
                                        l.code !== project.source_lang
                                    )
                                    .map(lang => (
                                        <option key={lang.code} value={lang.code}>
                                            {lang.name}
                                        </option>
                                    ))}
                            </select>
                            <div className="add-lang-actions">
                                <button
                                    className="btn-confirm"
                                    disabled={!newLangToAdd}
                                    onClick={async () => {
                                        if (newLangToAdd) {
                                            try {
                                                await addTranslation(project.id, newLangToAdd);
                                                setPendingLangs(prev => [...prev, newLangToAdd]);
                                                setIsAddingLang(false);
                                                setNewLangToAdd('');
                                            } catch (error) {
                                                alert('Failed to start translation');
                                            }
                                        }
                                    }}
                                >
                                    Add
                                </button>
                                <button
                                    className="btn-cancel"
                                    onClick={() => {
                                        setIsAddingLang(false);
                                        setNewLangToAdd('');
                                    }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}

                    <button
                        className="reset-btn"
                        onClick={() => setSettings(DEFAULT_TEXT_SETTINGS)}
                    >
                        Reset to Default
                    </button>
                </div>
            )}

            {selectedWord && (
                <WordPopup
                    word={selectedWord.word}
                    sourceLang={project.source_lang}
                    targetLang={currentLang}
                    position={selectedWord.position}
                    onClose={() => setSelectedWord(null)}
                />
            )}
        </div>
    );
};

export default TextReader;
