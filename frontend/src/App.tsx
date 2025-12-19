/**
 * Language Learning App - Main Application
 */
import { useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { VideoPlayer } from './components/VideoPlayer';
import { TextReader } from './components/TextReader';
import { Settings } from './components/Settings';
import { getProject, type ProjectWithSubtitles } from './services/api';
import './index.css';

type View = 'dashboard' | 'video' | 'text' | 'settings';

function App() {
  const [currentView, setCurrentView] = useState<View>('dashboard');
  const [currentProject, setCurrentProject] = useState<ProjectWithSubtitles | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleOpenProject = async (projectId: string, targetLang?: string) => {
    setIsLoading(true);
    try {
      const project = await getProject(projectId, targetLang);
      setCurrentProject(project);
      setCurrentView(project.type === 'video' ? 'video' : 'text');
    } catch (error) {
      console.error('Failed to load project:', error);
      alert('Failed to load project');
    }
    setIsLoading(false);
  };

  const handleLanguageChange = async (lang: string) => {
    if (currentProject) {
      setIsLoading(true);
      try {
        const project = await getProject(currentProject.id, lang);
        setCurrentProject(project);
      } catch (error) {
        console.error('Failed to change language:', error);
        alert('Failed to load subtitles for selected language');
      }
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    setCurrentView('dashboard');
    setCurrentProject(null);
  };

  const handleOpenSettings = () => {
    setCurrentView('settings');
  };

  const handleSettingsSave = () => {
    // Could trigger a refresh or show notification
    console.log('Settings saved');
  };

  // Loading overlay
  if (isLoading) {
    return (
      <div className="app-loading">
        <div className="loading-spinner" />
        <p>Loading project...</p>
      </div>
    );
  }

  // Render based on current view
  switch (currentView) {
    case 'video':
      return currentProject ? (
        <VideoPlayer
          project={currentProject}
          onBack={handleBack}
          onLanguageChange={handleLanguageChange}
        />
      ) : null;

    case 'text':
      return currentProject ? (
        <TextReader
          project={currentProject}
          onBack={handleBack}
          onLanguageChange={handleLanguageChange}
        />
      ) : null;

    case 'settings':
      return (
        <Settings onBack={handleBack} onSave={handleSettingsSave} />
      );

    default:
      return (
        <Dashboard
          onOpenProject={handleOpenProject}
          onOpenSettings={handleOpenSettings}
        />
      );
  }
}

export default App;
