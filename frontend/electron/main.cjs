const { app, BrowserWindow, ipcMain, dialog, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');

// Register the custom protocol scheme before app is ready
protocol.registerSchemesAsPrivileged([
    {
        scheme: 'localvideo',
        privileges: {
            standard: true,
            secure: true,
            supportFetchAPI: true,
            stream: true,
            bypassCSP: true
        }
    }
]);

function createWindow() {
    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.cjs'),
        },
        autoHideMenuBar: true, // Hide the default menu bar for a cleaner look
    });

    // Load the Vite dev server URL in development
    // In production, this would load the built index.html
    const devUrl = 'http://localhost:3000';
    win.loadURL(devUrl);

    // Open the DevTools.
    // win.webContents.openDevTools();
}

app.whenReady().then(() => {
    // Register custom protocol to serve local video files
    // URL format: localvideo://C:/path/to/video.mp4 (forward slashes)
    protocol.handle('localvideo', (request) => {
        // Extract file path from URL
        // localvideo://C:/Users/... -> C:/Users/...
        let filePath = request.url.replace('localvideo://', '');
        
        // Decode URI components (handles spaces and special chars)
        filePath = decodeURIComponent(filePath);
        
        // On Windows, convert forward slashes to backslashes
        if (process.platform === 'win32') {
            filePath = filePath.replace(/\//g, '\\');
        }
        
        // Check if file exists
        if (!fs.existsSync(filePath)) {
            console.error('Video file not found:', filePath);
            return new Response('File not found', { status: 404 });
        }
        
        // Use net.fetch with file:// protocol for proper streaming
        return net.fetch('file://' + filePath);
    });

    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });

    // Handle IPC for selecting a video file
    ipcMain.handle('dialog:selectVideo', async () => {
        const { canceled, filePaths } = await dialog.showOpenDialog({
            properties: ['openFile'],
            filters: [
                { name: 'Videos', extensions: ['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv', 'm4v', 'ts', 'mts'] }
            ]
        });
        if (canceled) {
            return null;
        } else {
            return filePaths[0]; // Return the first selected file path
        }
    });

    // Handle IPC for getting video path from project
    ipcMain.handle('video:getPath', async (event, projectId) => {
        try {
            // Fetch project data from backend API
            const response = await net.fetch(`http://localhost:8000/api/project/${projectId}`);
            if (!response.ok) {
                throw new Error('Failed to fetch project');
            }
            const project = await response.json();
            
            // Return the source path (original file)
            return project.source_path || null;
        } catch (error) {
            console.error('Failed to get video path:', error);
            return null;
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
