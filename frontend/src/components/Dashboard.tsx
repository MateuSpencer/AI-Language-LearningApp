/**
 * Dashboard - Main view showing all projects with import options
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { Project } from '../services/api';
import {
    getProjects,
    importVideo,
    importText,
    processVideo,
    deleteProject,
    getProjectStatus,
    convertToMp4,
    getConversionStatus,
    cancelConversion,
    needsConversion,
} from '../services/api';
import './Dashboard.css';

interface DashboardProps {
    onOpenProject: (projectId: string) => void;
    onOpenSettings: () => void;
}

// Language options
const LANGUAGES = [
    { code: 'en', name: 'English' },
    { code: 'de', name: 'German' },
    { code: 'es', name: 'Spanish' },
    { code: 'fr', name: 'French' },
    { code: 'it', name: 'Italian' },
    { code: 'pt', name: 'Portuguese' },
    { code: 'nl', name: 'Dutch' },
    { code: 'pl', name: 'Polish' },
    { code: 'ja', name: 'Japanese' },
    { code: 'ko', name: 'Korean' },
    { code: 'zh', name: 'Chinese' },
    { code: 'ru', name: 'Russian' },
    { code: 'da', name: 'Danish' },
];

const VALID_VIDEO_EXTENSIONS = ['.mp4', '.mkv', '.avi', '.mov', '.webm'];

export const Dashboard: React.FC<DashboardProps> = ({ onOpenProject, onOpenSettings }) => {
    const [projects, setProjects] = useState<Project[]>([]);
    const [showVideoModal, setShowVideoModal] = useState(false);
    const [showTextModal, setShowTextModal] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Form states
    const [videoForm, setVideoForm] = useState({
        title: '',
        source_path: '',
        source_lang: 'de',
        target_languages: ['en'] as string[],
        file: null as File | null,
    });
    const [textForm, setTextForm] = useState({
        title: '',
        content: '',
        source_lang: 'de',
        target_languages: ['en'] as string[],
    });

    // Filter and sort state
    const [filterType, setFilterType] = useState<'all' | 'video' | 'text'>('all');
    const [filterStatus, setFilterStatus] = useState<'all' | 'ready' | 'processing' | 'error'>('all');
    const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'az' | 'za'>('newest');

    // Conversion progress tracking (project_id -> progress percentage)
    const [conversionProgress, setConversionProgress] = useState<Record<string, number>>({});

    // Load projects
    const loadProjects = async () => {
        try {
            const data = await getProjects();
            setProjects(data);
        } catch (error) {
            console.error('Failed to load projects:', error);
        }
        setIsLoading(false);
    };

    useEffect(() => {
        loadProjects();
    }, []);

    // Poll for processing projects
    useEffect(() => {
        const processingProjects = projects.filter((p) => p.status === 'processing');
        if (processingProjects.length === 0) return;

        const interval = setInterval(async () => {
            for (const project of processingProjects) {
                try {
                    const status = await getProjectStatus(project.id);
                    if (status.status !== 'processing') {
                        loadProjects();
                    }
                } catch (error) {
                    console.error('Status check failed:', error);
                }
            }
        }, 3000);

        return () => clearInterval(interval);
    }, [projects]);

    // Poll for converting projects (with progress updates)
    useEffect(() => {
        const convertingProjects = projects.filter((p) => p.status === 'converting');
        if (convertingProjects.length === 0) return;

        const interval = setInterval(async () => {
            for (const project of convertingProjects) {
                try {
                    const status = await getConversionStatus(project.id);
                    setConversionProgress(prev => ({
                        ...prev,
                        [project.id]: status.progress
                    }));

                    // If conversion is complete or cancelled, reload
                    if (!status.converting || status.status === 'ready' || status.status === 'error') {
                        loadProjects();
                        setConversionProgress(prev => {
                            const next = { ...prev };
                            delete next[project.id];
                            return next;
                        });
                    }
                } catch (error) {
                    console.error('Conversion status check failed:', error);
                }
            }
        }, 1000); // Poll more frequently for progress

        return () => clearInterval(interval);
    }, [projects]);

    // Handle file selection from file input or drag & drop
    const handleFileSelect = useCallback((file: File) => {
        const ext = '.' + file.name.split('.').pop()?.toLowerCase();
        if (!VALID_VIDEO_EXTENSIONS.includes(ext)) {
            alert(`Invalid video format. Supported formats: ${VALID_VIDEO_EXTENSIONS.join(', ')}`);
            return;
        }

        // Generate title from filename
        const title = file.name.replace(/\.[^/.]+$/, '').replace(/[._-]/g, ' ');

        setVideoForm({
            ...videoForm, // Keep existing state
            title: title,
            source_path: (file as any).path || '', // Don't use file.name as fallback, force manual entry
            file: file,
        });
        setShowVideoModal(true);
    }, [videoForm]);

    // Drag and drop handlers
    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);

        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileSelect(files[0]);
        }
    }, [handleFileSelect]);

    const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (files && files.length > 0) {
            handleFileSelect(files[0]);
        }
    };

    const openFileBrowser = async () => {
        if (window.electron) {
            try {
                const path = await window.electron.selectVideoFile();
                if (path) {
                    // Extract filename from path for the title
                    const filename = path.split(/[/\\]/).pop() || '';
                    const title = filename.replace(/\.[^/.]+$/, '').replace(/[._-]/g, ' ');

                    setVideoForm({
                        ...videoForm,
                        title: title || videoForm.title,
                        source_path: path,
                        file: null, // No File object needed/available in Electron mode
                    });
                    setShowVideoModal(true);
                }
            } catch (error) {
                console.error('Failed to open native file dialog:', error);
            }
        } else {
            fileInputRef.current?.click();
        }
    };

    const handleImportVideo = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!videoForm.source_path) {
            alert('Please enter the full file path');
            return;
        }

        // Basic check for absolute path (windows or unix style)
        if (!videoForm.source_path.includes('\\') && !videoForm.source_path.includes('/')) {
            alert('Please enter a full path (e.g. C:\\Videos\\movie.mp4), not just a filename.');
            return;
        }

        try {
            const project = await importVideo({
                title: videoForm.title,
                source_path: videoForm.source_path,
                source_lang: videoForm.source_lang,
                target_languages: videoForm.target_languages,
            });

            // Immediately add project to state (shows instantly)
            setProjects(prev => [project, ...prev]);
            setShowVideoModal(false);
            setVideoForm({ title: '', source_path: '', source_lang: 'de', target_languages: ['en'], file: null });

            // Start processing in background (don't await)
            processVideo(project.id).catch(console.error);
        } catch (error: any) {
            console.error('Import failed:', error);
            const detail = error.response?.data?.detail || error.message || 'Unknown error';
            alert(`Failed to import video: ${detail}`);
        }
    };

    const handleImportText = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const project = await importText(textForm);

            // Immediately add project to state (shows instantly)
            setProjects(prev => [project, ...prev]);
            setShowTextModal(false);
            setTextForm({ title: '', content: '', source_lang: 'de', target_languages: ['en'] });
        } catch (error) {
            console.error('Import failed:', error);
            alert('Failed to import text.');
        }
    };

    const handleDeleteProject = async (projectId: string) => {
        if (!confirm('Are you sure you want to delete this project?')) return;
        try {
            await deleteProject(projectId);
            loadProjects();
        } catch (error) {
            console.error('Delete failed:', error);
        }
    };

    const handleProcessVideo = async (projectId: string) => {
        try {
            await processVideo(projectId);
            loadProjects();
        } catch (error) {
            console.error('Process failed:', error);
        }
    };

    const handleConvertToMp4 = async (projectId: string) => {
        try {
            const result = await convertToMp4(projectId);
            // Reload to show new converting project
            loadProjects();
            // Initialize progress tracking for the new project
            setConversionProgress(prev => ({ ...prev, [result.new_project_id]: 0 }));
        } catch (error: any) {
            const detail = error.response?.data?.detail || 'Conversion failed';
            alert(detail);
        }
    };

    const handleCancelConversion = async (projectId: string) => {
        if (!confirm('Are you sure you want to cancel this conversion?')) return;
        try {
            await cancelConversion(projectId);
            loadProjects();
            setConversionProgress(prev => {
                const next = { ...prev };
                delete next[projectId];
                return next;
            });
        } catch (error) {
            console.error('Cancel failed:', error);
        }
    };

    const getStatusBadge = (status: string) => {
        const badges: Record<string, { class: string; text: string }> = {
            imported: { class: 'status-imported', text: 'Ready to Process' },
            processing: { class: 'status-processing', text: 'Processing...' },
            converting: { class: 'status-processing', text: 'Converting...' },
            ready: { class: 'status-ready', text: 'Ready' },
            error: { class: 'status-error', text: 'Error' },
        };
        return badges[status] || { class: '', text: status };
    };

    if (isLoading) {
        return (
            <div className="dashboard loading">
                <div className="loading-spinner" />
                <p>Loading projects...</p>
            </div>
        );
    }

    return (
        <div
            className={`dashboard ${isDragging ? 'dragging' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            {/* Hidden file input */}
            <input
                ref={fileInputRef}
                type="file"
                accept=".mp4,.mkv,.avi,.mov,.webm"
                onChange={handleFileInputChange}
                style={{ display: 'none' }}
            />

            {/* Drag overlay */}
            {isDragging && (
                <div className="drag-overlay">
                    <div className="drag-content">
                        <span className="drag-icon">🎬</span>
                        <h2>Drop video here</h2>
                        <p>Supported formats: MP4, MKV, AVI, MOV, WebM</p>
                    </div>
                </div>
            )}

            <header className="dashboard-header">
                <div className="header-content">
                    <div className="logo">
                        <span className="logo-icon">🎓</span>
                        <h1>Language Learning App</h1>
                    </div>
                    <p className="subtitle">Learn any language through videos and texts</p>
                </div>
                <div className="header-actions">
                    <button className="btn btn-primary" onClick={() => setShowVideoModal(true)}>
                        <span className="icon">🎬</span> Import Video
                    </button>
                    <button className="btn btn-secondary" onClick={() => setShowTextModal(true)}>
                        <span className="icon">📖</span> Import Text
                    </button>
                    <button className="btn btn-icon" onClick={onOpenSettings} title="Settings">
                        ⚙️
                    </button>
                </div>
            </header>

            <main className="dashboard-content">
                {projects.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-icon">📚</div>
                        <h2>No projects yet</h2>
                        <p>Import a video or text to start learning!</p>
                        <div className="empty-actions">
                            <button className="btn btn-primary" onClick={() => setShowVideoModal(true)}>
                                <span className="icon">🎬</span> Import Video
                            </button>
                            <button className="btn btn-secondary" onClick={() => setShowTextModal(true)}>
                                <span className="icon">📖</span> Import Text
                            </button>
                        </div>
                        <p className="drag-hint">Or drag & drop a video file anywhere</p>
                    </div>
                ) : (
                    <>
                        {/* Filter Bar */}
                        <div className="filter-bar">
                            <div className="filter-group">
                                <label>Type:</label>
                                <select value={filterType} onChange={(e) => setFilterType(e.target.value as any)}>
                                    <option value="all">All</option>
                                    <option value="video">Videos</option>
                                    <option value="text">Text</option>
                                </select>
                            </div>
                            <div className="filter-group">
                                <label>Status:</label>
                                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as any)}>
                                    <option value="all">All</option>
                                    <option value="ready">Ready</option>
                                    <option value="processing">Processing</option>
                                    <option value="error">Error</option>
                                </select>
                            </div>
                            <div className="filter-group">
                                <label>Sort:</label>
                                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)}>
                                    <option value="newest">Newest First</option>
                                    <option value="oldest">Oldest First</option>
                                    <option value="az">A-Z</option>
                                    <option value="za">Z-A</option>
                                </select>
                            </div>
                        </div>

                        <div className="projects-grid">
                            {projects
                                .filter(p => filterType === 'all' || p.type === filterType)
                                .filter(p => filterStatus === 'all' || p.status === filterStatus)
                                .sort((a, b) => {
                                    switch (sortBy) {
                                        case 'oldest': return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                                        case 'az': return a.title.localeCompare(b.title);
                                        case 'za': return b.title.localeCompare(a.title);
                                        default: return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
                                    }
                                })
                                .map((project) => {
                                    const badge = getStatusBadge(project.status);
                                    const fileExt = project.source_path ? project.source_path.split('.').pop()?.toUpperCase() : null;
                                    return (
                                        <div key={project.id} className="project-card">
                                            {/* Header with title and status */}
                                            <div className="project-header">
                                                <h3 className="project-title">{project.title}</h3>
                                                <span className={`status-badge ${badge.class}`}>
                                                    {badge.text}
                                                </span>
                                            </div>

                                            {/* Meta info row */}
                                            <div className="project-meta">
                                                <span className="project-type-badge">
                                                    {project.type === 'video' ? '🎬 Video' : '📖 Text'}
                                                    {project.type === 'video' && fileExt && (
                                                        <span className="format-badge">{fileExt}</span>
                                                    )}
                                                </span>
                                                <span className="language-pair">
                                                    {project.source_lang.toUpperCase()} → {Object.keys(project.subtitles || {}).length} translation(s)
                                                </span>
                                            </div>

                                            {/* Progress bar for processing/converting */}
                                            {(project.status === 'processing' || project.status === 'converting') && (
                                                <div className="progress-container">
                                                    <div className="progress-bar">
                                                        <div
                                                            className="progress-fill"
                                                            style={{
                                                                width: project.status === 'converting'
                                                                    ? `${conversionProgress[project.id] || 0}%`
                                                                    : '60%'
                                                            }}
                                                        ></div>
                                                    </div>
                                                    <span className="progress-text">
                                                        {project.status === 'converting'
                                                            ? `Converting to MP4... ${conversionProgress[project.id] || 0}%`
                                                            : 'Processing...'}
                                                    </span>
                                                </div>
                                            )}

                                            {/* Actions */}
                                            <div className="project-actions">
                                                {/* Open button - only show for ready projects that are MP4 or text */}
                                                {project.status === 'ready' && (
                                                    project.type === 'text' || !needsConversion(project.source_path)
                                                ) && (
                                                        <button
                                                            className="btn btn-open"
                                                            onClick={() => onOpenProject(project.id)}
                                                        >
                                                            Open
                                                        </button>
                                                    )}

                                                {/* For ready non-MP4 videos, show convert button instead of open */}
                                                {project.status === 'ready' && project.type === 'video' && needsConversion(project.source_path) && (
                                                    <button
                                                        className="btn btn-convert"
                                                        onClick={() => handleConvertToMp4(project.id)}
                                                        title="Convert to MP4 for compatibility"
                                                    >
                                                        Convert to MP4
                                                    </button>
                                                )}

                                                {project.status === 'imported' && project.type === 'video' && (
                                                    <button
                                                        className="btn btn-process"
                                                        onClick={() => handleProcessVideo(project.id)}
                                                    >
                                                        Process
                                                    </button>
                                                )}

                                                {/* Cancel button for converting */}
                                                {project.status === 'converting' && (
                                                    <button
                                                        className="btn btn-cancel"
                                                        onClick={() => handleCancelConversion(project.id)}
                                                    >
                                                        Cancel
                                                    </button>
                                                )}

                                                {/* Retry button for errors */}
                                                {project.status === 'error' && project.type === 'video' && (
                                                    <button
                                                        className="btn btn-process"
                                                        onClick={() => handleConvertToMp4(project.id)}
                                                    >
                                                        Retry
                                                    </button>
                                                )}

                                                <button
                                                    className="btn btn-delete"
                                                    onClick={() => handleDeleteProject(project.id)}
                                                >
                                                    🗑️
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                        </div>
                    </>
                )}
            </main>

            {/* Video Import Modal */}
            {showVideoModal && (
                <div className="modal-overlay" onClick={() => setShowVideoModal(false)}>
                    <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
                        <h2>Import Video</h2>
                        <form onSubmit={handleImportVideo}>
                            <div className="form-group">
                                <label>Video File</label>
                                <div className="file-picker-group">
                                    <button type="button" className="btn btn-browse" onClick={openFileBrowser}>
                                        📁 Browse...
                                    </button>
                                    {(videoForm.file || (window.electron && videoForm.source_path)) && (
                                        <span className="file-selected">
                                            ✓ {videoForm.file?.name || videoForm.source_path.split(/[/\\]/).pop()}
                                        </span>
                                    )}
                                </div>
                                <div className="path-input-group">
                                    <label className="path-label">Or enter full file path:</label>
                                    <input
                                        type="text"
                                        value={videoForm.source_path}
                                        onChange={(e) => setVideoForm({ ...videoForm, source_path: e.target.value })}
                                        placeholder="e.g., D:\Movies\german_film.mp4"
                                        className="path-input"
                                    />
                                </div>
                                <small className="path-tip">
                                    💡 Tip: Right-click your video file in File Explorer, hold Shift, and select "Copy as path"
                                </small>
                            </div>
                            <div className="form-group">
                                <label>Title</label>
                                <input
                                    type="text"
                                    value={videoForm.title}
                                    onChange={(e) => setVideoForm({ ...videoForm, title: e.target.value })}
                                    placeholder="e.g., Dark Season 1 Episode 1"
                                    required
                                />
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label>Video Language (spoken)</label>
                                    <select
                                        value={videoForm.source_lang}
                                        onChange={(e) => setVideoForm({ ...videoForm, source_lang: e.target.value })}
                                    >
                                        {LANGUAGES.map((lang) => (
                                            <option key={lang.code} value={lang.code}>
                                                {lang.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="form-group">
                                <label>Translate To (select multiple)</label>
                                <div className="checkbox-group">
                                    {LANGUAGES.filter(l => l.code !== videoForm.source_lang).map((lang) => (
                                        <label key={lang.code} className="checkbox-label">
                                            <input
                                                type="checkbox"
                                                checked={videoForm.target_languages.includes(lang.code)}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setVideoForm({
                                                            ...videoForm,
                                                            target_languages: [...videoForm.target_languages, lang.code]
                                                        });
                                                    } else {
                                                        setVideoForm({
                                                            ...videoForm,
                                                            target_languages: videoForm.target_languages.filter(c => c !== lang.code)
                                                        });
                                                    }
                                                }}
                                            />
                                            {lang.name}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="btn btn-cancel" onClick={() => setShowVideoModal(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary" disabled={!videoForm.source_path}>
                                    Import & Process
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Text Import Modal */}
            {showTextModal && (
                <div className="modal-overlay" onClick={() => setShowTextModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <h2>Import Text</h2>
                        <form onSubmit={handleImportText}>
                            <div className="form-group">
                                <label>Title</label>
                                <input
                                    type="text"
                                    value={textForm.title}
                                    onChange={(e) => setTextForm({ ...textForm, title: e.target.value })}
                                    placeholder="e.g., German News Article"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Text Content</label>
                                <textarea
                                    value={textForm.content}
                                    onChange={(e) => setTextForm({ ...textForm, content: e.target.value })}
                                    placeholder="Paste your text here..."
                                    rows={10}
                                    required
                                />
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label>Text Language</label>
                                    <select
                                        value={textForm.source_lang}
                                        onChange={(e) => setTextForm({ ...textForm, source_lang: e.target.value })}
                                    >
                                        {LANGUAGES.map((lang) => (
                                            <option key={lang.code} value={lang.code}>
                                                {lang.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="form-group">
                                <label>Translate To (select multiple)</label>
                                <div className="checkbox-group">
                                    {LANGUAGES.filter(l => l.code !== textForm.source_lang).map((lang) => (
                                        <label key={lang.code} className="checkbox-label">
                                            <input
                                                type="checkbox"
                                                checked={textForm.target_languages.includes(lang.code)}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setTextForm({
                                                            ...textForm,
                                                            target_languages: [...textForm.target_languages, lang.code]
                                                        });
                                                    } else {
                                                        setTextForm({
                                                            ...textForm,
                                                            target_languages: textForm.target_languages.filter(c => c !== lang.code)
                                                        });
                                                    }
                                                }}
                                            />
                                            {lang.name}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="btn btn-cancel" onClick={() => setShowTextModal(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Import & Translate
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
