/**
 * Settings - API Key configuration and help
 */
import React, { useState, useEffect } from 'react';
import './Settings.css';

interface SettingsProps {
    onBack: () => void;
    onSave: () => void;
}

interface ApiKeys {
    assemblyai_key: string;
    deepl_key: string;
}

export const Settings: React.FC<SettingsProps> = ({ onBack, onSave }) => {
    const [keys, setKeys] = useState<ApiKeys>({
        assemblyai_key: '',
        deepl_key: '',
    });
    const [isSaving, setIsSaving] = useState(false);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
    const [showAssemblyHelp, setShowAssemblyHelp] = useState(false);
    const [showDeepLHelp, setShowDeepLHelp] = useState(false);

    // Load current keys
    useEffect(() => {
        const loadKeys = async () => {
            try {
                const response = await fetch('http://localhost:8000/api/settings/keys');
                if (response.ok) {
                    const data = await response.json();
                    setKeys(data);
                }
            } catch (error) {
                console.error('Failed to load keys:', error);
            }
        };
        loadKeys();
    }, []);

    const handleSave = async () => {
        setIsSaving(true);
        setSaveStatus('idle');

        try {
            const response = await fetch('http://localhost:8000/api/settings/keys', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(keys),
            });

            if (response.ok) {
                setSaveStatus('success');
                onSave();
                setTimeout(() => setSaveStatus('idle'), 3000);
            } else {
                setSaveStatus('error');
            }
        } catch (error) {
            console.error('Failed to save keys:', error);
            setSaveStatus('error');
        }

        setIsSaving(false);
    };

    return (
        <div className="settings-container">
            <header className="settings-header">
                <button className="back-btn" onClick={onBack}>
                    <span>←</span> Back
                </button>
                <h1>Settings</h1>
                <div className="header-spacer" />
            </header>

            <main className="settings-content">
                <section className="settings-section">
                    <h2>🔑 API Keys</h2>
                    <p className="section-description">
                        Configure your API keys for transcription and translation services.
                        These keys are stored locally on your computer.
                    </p>

                    {/* AssemblyAI Key */}
                    <div className="api-key-group">
                        <div className="api-key-header">
                            <label>AssemblyAI API Key</label>
                            <button
                                className="help-btn"
                                onClick={() => setShowAssemblyHelp(!showAssemblyHelp)}
                                title="How to get this key"
                            >
                                ?
                            </button>
                        </div>

                        {showAssemblyHelp && (
                            <div className="help-panel">
                                <h4>How to get your AssemblyAI API Key:</h4>
                                <ol>
                                    <li>Go to <a href="https://www.assemblyai.com/" target="_blank" rel="noopener noreferrer">assemblyai.com</a></li>
                                    <li>Click "Get Started Free" and create an account</li>
                                    <li>After signing in, go to your Dashboard</li>
                                    <li>Copy your API key from the dashboard</li>
                                </ol>
                                <div className="help-note">
                                    <strong>💡 Free Tier:</strong> ~100 hours of transcription per month
                                </div>
                            </div>
                        )}

                        <input
                            type="password"
                            value={keys.assemblyai_key}
                            onChange={(e) => setKeys({ ...keys, assemblyai_key: e.target.value })}
                            placeholder="Enter your AssemblyAI API key"
                            className="api-key-input"
                        />
                    </div>

                    {/* DeepL Key */}
                    <div className="api-key-group">
                        <div className="api-key-header">
                            <label>DeepL API Key</label>
                            <button
                                className="help-btn"
                                onClick={() => setShowDeepLHelp(!showDeepLHelp)}
                                title="How to get this key"
                            >
                                ?
                            </button>
                        </div>

                        {showDeepLHelp && (
                            <div className="help-panel">
                                <h4>How to get your DeepL API Key:</h4>
                                <ol>
                                    <li>Go to <a href="https://www.deepl.com/pro-api" target="_blank" rel="noopener noreferrer">deepl.com/pro-api</a></li>
                                    <li>Click "Sign up for free" under the "DeepL API Free" plan</li>
                                    <li>Create an account and verify your email</li>
                                    <li>Go to your Account → API Keys</li>
                                    <li>Copy your Authentication Key</li>
                                </ol>
                                <div className="help-note">
                                    <strong>💡 Free Tier:</strong> 500,000 characters per month
                                </div>
                            </div>
                        )}

                        <input
                            type="password"
                            value={keys.deepl_key}
                            onChange={(e) => setKeys({ ...keys, deepl_key: e.target.value })}
                            placeholder="Enter your DeepL API key"
                            className="api-key-input"
                        />
                    </div>

                    <div className="settings-actions">
                        <button
                            className="btn btn-primary save-btn"
                            onClick={handleSave}
                            disabled={isSaving}
                        >
                            {isSaving ? 'Saving...' : 'Save API Keys'}
                        </button>

                        {saveStatus === 'success' && (
                            <span className="save-status success">✓ Keys saved successfully!</span>
                        )}
                        {saveStatus === 'error' && (
                            <span className="save-status error">✗ Failed to save keys</span>
                        )}
                    </div>
                </section>

                <section className="settings-section">
                    <h2>ℹ️ About</h2>
                    <p className="about-text">
                        Language Learning App is a local desktop application for learning languages
                        through videos and texts. It replaces paid services like Language Reactor
                        and Readlang by running locally with free-tier cloud APIs.
                    </p>
                    <div className="about-features">
                        <div className="feature">
                            <span className="feature-icon">🎬</span>
                            <span>Video Learning with interactive subtitles</span>
                        </div>
                        <div className="feature">
                            <span className="feature-icon">📖</span>
                            <span>Text Learning with interlinear translations</span>
                        </div>
                        <div className="feature">
                            <span className="feature-icon">🔊</span>
                            <span>Click-to-speak pronunciation</span>
                        </div>
                        <div className="feature">
                            <span className="feature-icon">⌨️</span>
                            <span>Keyboard shortcuts for navigation</span>
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
};

export default Settings;
