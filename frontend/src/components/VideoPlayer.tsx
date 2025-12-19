/**
 * VideoPlayer - Custom video player with subtitle overlay and controls
 */
import React, { useRef, useState, useEffect } from 'react';
import type { ProjectWithSubtitles } from '../services/api';
import { getVideoStreamUrl, addTranslation, SUPPORTED_LANGUAGES, getLanguageName } from '../services/api';
import { useSubtitleSync } from '../hooks/useSubtitleSync';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { SubtitleOverlay } from './SubtitleOverlay';
import './VideoPlayer.css';

interface SubtitleSettings {
    fontSize: number;
    translationSize: number;
    textColor: string;
    translationColor: string;
    backgroundColor: string;
    backgroundOpacity: number;
    maxWidth: number;          // percentage 50-100
    verticalPosition: number;  // pixels from bottom
    backgroundBlur: number;    // blur in pixels
}

const DEFAULT_SUBTITLE_SETTINGS: SubtitleSettings = {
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

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

interface VideoPlayerProps {
    project: ProjectWithSubtitles;
    onBack: () => void;
    onLanguageChange?: (lang: string) => void;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({ project, onBack, onLanguageChange }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [volume, setVolume] = useState(1);
    const [progress, setProgress] = useState(0);
    const [duration, setDuration] = useState(0);
    const [showControls, setShowControls] = useState(true);
    const [playbackSpeed, setPlaybackSpeed] = useState(1);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [subtitleSettings, setSubtitleSettings] = useState<SubtitleSettings>(DEFAULT_SUBTITLE_SETTINGS);
    const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Language management
    const [currentLang, setCurrentLang] = useState(project.current_language || 'en');
    const [isAddingLang, setIsAddingLang] = useState(false);
    const [newLangToAdd, setNewLangToAdd] = useState('');
    const [pendingLangs, setPendingLangs] = useState<string[]>([]);

    // Poll for pending translations
    useEffect(() => {
        if (pendingLangs.length === 0) return;

        const interval = setInterval(() => {
            // Check if any pending lang is now in available_languages
            const nowReady = pendingLangs.filter(lang =>
                project.available_languages.includes(lang)
            );
            if (nowReady.length > 0) {
                setPendingLangs(prev => prev.filter(l => !nowReady.includes(l)));
            }
        }, 3000);

        return () => clearInterval(interval);
    }, [pendingLangs, project.available_languages]);

    const { currentSubtitle, currentSubtitleIndex } = useSubtitleSync({
        videoRef,
        subtitles: project.subtitle_data || [],
    });

    useKeyboardShortcuts({
        videoRef,
        subtitles: project.subtitle_data || [],
        currentSubtitleIndex,
    });

    // Load settings from localStorage
    useEffect(() => {
        const saved = localStorage.getItem('subtitleSettings');
        if (saved) {
            try {
                setSubtitleSettings({ ...DEFAULT_SUBTITLE_SETTINGS, ...JSON.parse(saved) });
            } catch (e) {
                console.error('Failed to load subtitle settings');
            }
        }
    }, []);

    // Save settings to localStorage
    useEffect(() => {
        localStorage.setItem('subtitleSettings', JSON.stringify(subtitleSettings));
    }, [subtitleSettings]);

    // Handle fullscreen changes
    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    // Auto-hide controls
    useEffect(() => {
        const handleMouseMove = () => {
            setShowControls(true);
            if (controlsTimeoutRef.current) {
                clearTimeout(controlsTimeoutRef.current);
            }
            if (isPlaying) {
                controlsTimeoutRef.current = setTimeout(() => {
                    setShowControls(false);
                }, 3000);
            }
        };

        window.addEventListener('mousemove', handleMouseMove);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            if (controlsTimeoutRef.current) {
                clearTimeout(controlsTimeoutRef.current);
            }
        };
    }, [isPlaying]);

    const handlePlayPause = () => {
        if (videoRef.current) {
            if (videoRef.current.paused) {
                videoRef.current.play();
                setIsPlaying(true);
            } else {
                videoRef.current.pause();
                setIsPlaying(false);
            }
        }
    };

    const handleTimeUpdate = () => {
        if (videoRef.current) {
            setProgress(videoRef.current.currentTime);
        }
    };

    const handleLoadedMetadata = () => {
        if (videoRef.current) {
            setDuration(videoRef.current.duration);
        }
    };

    const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (videoRef.current) {
            const rect = e.currentTarget.getBoundingClientRect();
            const pos = (e.clientX - rect.left) / rect.width;
            videoRef.current.currentTime = pos * duration;
        }
    };

    const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newVolume = parseFloat(e.target.value);
        setVolume(newVolume);
        if (videoRef.current) {
            videoRef.current.volume = newVolume;
        }
    };

    const handleSeek = (time: number) => {
        if (videoRef.current) {
            videoRef.current.currentTime = time;
        }
    };

    const handleSpeedChange = (speed: number) => {
        setPlaybackSpeed(speed);
        if (videoRef.current) {
            videoRef.current.playbackRate = speed;
        }
    };

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            containerRef.current?.requestFullscreen();
        } else {
            document.exitFullscreen();
        }
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <div className="video-player-container" ref={containerRef}>
            <div className={`video-player-wrapper ${showControls ? 'controls-visible' : ''}`}>
                <video
                    ref={videoRef}
                    className="video-element"
                    src={getVideoStreamUrl(project.id)}
                    onTimeUpdate={handleTimeUpdate}
                    onLoadedMetadata={handleLoadedMetadata}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onClick={handlePlayPause}
                />

                <SubtitleOverlay
                    subtitle={currentSubtitle}
                    learningLang={project.source_lang}
                    nativeLang={project.current_language || 'en'}
                    onSeek={handleSeek}
                    settings={subtitleSettings}
                />

                <div className={`video-controls ${showControls ? 'visible' : ''}`}>
                    <div className="controls-top">
                        <button className="control-btn back-btn" onClick={onBack}>
                            <span>←</span> Back
                        </button>
                        <h2 className="video-title">{project.title}</h2>
                        <div className="top-right-controls">
                            <button
                                className="control-btn settings-btn"
                                onClick={() => setShowSettings(!showSettings)}
                                title="Subtitle Settings"
                            >
                                ⚙️
                            </button>
                        </div>
                    </div>

                    <div className="controls-bottom">
                        <button className="control-btn play-btn" onClick={handlePlayPause}>
                            {isPlaying ? '⏸' : '▶'}
                        </button>

                        <span className="time-display">{formatTime(progress)}</span>

                        <div className="progress-bar" onClick={handleProgressClick}>
                            <div
                                className="progress-fill"
                                style={{ width: `${(progress / duration) * 100}%` }}
                            />
                            <div
                                className="progress-handle"
                                style={{ left: `${(progress / duration) * 100}%` }}
                            />
                        </div>

                        <span className="time-display">{formatTime(duration)}</span>

                        {/* Speed Control */}
                        <div className="speed-control">
                            <select
                                value={playbackSpeed}
                                onChange={(e) => handleSpeedChange(parseFloat(e.target.value))}
                                className="speed-select"
                            >
                                {PLAYBACK_SPEEDS.map(speed => (
                                    <option key={speed} value={speed}>{speed}x</option>
                                ))}
                            </select>
                        </div>

                        <div className="volume-control">
                            <span className="volume-icon">{volume === 0 ? '🔇' : '🔊'}</span>
                            <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.1"
                                value={volume}
                                onChange={handleVolumeChange}
                                className="volume-slider"
                            />
                        </div>

                        <button className="control-btn fullscreen-btn" onClick={toggleFullscreen} title="Fullscreen">
                            {isFullscreen ? '⛶' : '⛶'}
                        </button>
                    </div>
                </div>

                {/* Subtitle Settings Panel */}
                {showSettings && (
                    <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
                        <h3>Subtitle Settings</h3>

                        <div className="setting-row">
                            <label>Learning Language Size</label>
                            <input
                                type="range"
                                min="16"
                                max="48"
                                value={subtitleSettings.fontSize}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    fontSize: parseInt(e.target.value)
                                })}
                            />
                            <span>{subtitleSettings.fontSize}px</span>
                        </div>

                        <div className="setting-row">
                            <label>Translation Size</label>
                            <input
                                type="range"
                                min="12"
                                max="32"
                                value={subtitleSettings.translationSize}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    translationSize: parseInt(e.target.value)
                                })}
                            />
                            <span>{subtitleSettings.translationSize}px</span>
                        </div>

                        <div className="setting-row">
                            <label>Text Color</label>
                            <input
                                type="color"
                                value={subtitleSettings.textColor}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    textColor: e.target.value
                                })}
                            />
                        </div>

                        <div className="setting-row">
                            <label>Translation Color</label>
                            <input
                                type="color"
                                value={subtitleSettings.translationColor}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    translationColor: e.target.value
                                })}
                            />
                        </div>

                        <div className="setting-row">
                            <label>Background</label>
                            <input
                                type="color"
                                value={subtitleSettings.backgroundColor}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    backgroundColor: e.target.value
                                })}
                            />
                            <input
                                type="range"
                                min="0"
                                max="100"
                                value={subtitleSettings.backgroundOpacity * 100}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    backgroundOpacity: parseInt(e.target.value) / 100
                                })}
                            />
                            <span>{Math.round(subtitleSettings.backgroundOpacity * 100)}%</span>
                        </div>

                        <div className="setting-row">
                            <label>Background Blur</label>
                            <input
                                type="range"
                                min="0"
                                max="20"
                                value={subtitleSettings.backgroundBlur}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    backgroundBlur: parseInt(e.target.value)
                                })}
                            />
                            <span>{subtitleSettings.backgroundBlur}px</span>
                        </div>

                        <div className="setting-row">
                            <label>Width</label>
                            <input
                                type="range"
                                min="50"
                                max="100"
                                value={subtitleSettings.maxWidth}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    maxWidth: parseInt(e.target.value)
                                })}
                            />
                            <span>{subtitleSettings.maxWidth}%</span>
                        </div>

                        <div className="setting-row">
                            <label>Position</label>
                            <input
                                type="range"
                                min="20"
                                max="200"
                                value={subtitleSettings.verticalPosition}
                                onChange={(e) => setSubtitleSettings({
                                    ...subtitleSettings,
                                    verticalPosition: parseInt(e.target.value)
                                })}
                            />
                            <span>{subtitleSettings.verticalPosition}px</span>
                        </div>

                        {/* Language Management Section */}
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
                            onClick={() => setSubtitleSettings(DEFAULT_SUBTITLE_SETTINGS)}
                        >
                            Reset to Default
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default VideoPlayer;
