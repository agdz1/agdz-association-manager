const { app, BrowserWindow, shell, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'جمعية أكدز — نظام التدبير الإداري والتربوي',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Load built offline Vite dist bundle
  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

function registerArchiveIpc() {
  ipcMain.handle('archive:chooseDir', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'اختر مجلد الأرشفة المستقل',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths || filePaths.length === 0) return { canceled: true, path: '' };
    return { canceled: false, path: filePaths[0] };
  });

  ipcMain.handle('archive:writeSnapshot', async (_, { folderPath, jsonContent }) => {
    try {
      if (!folderPath) return { success: false, error: 'لم يتم تحديد مسار المجلد' };
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }
      const mainFile = path.join(folderPath, 'agdz_archive_latest.json');
      const datedFile = path.join(folderPath, `agdz_archive_${new Date().toISOString().slice(0, 10)}.json`);
      fs.writeFileSync(mainFile, jsonContent, 'utf8');
      fs.writeFileSync(datedFile, jsonContent, 'utf8');
      return { success: true, mainFile, datedFile };
    } catch (err) {
      return { success: false, error: err?.message || String(err) };
    }
  });

  ipcMain.handle('archive:readSnapshot', async (_, { folderPath }) => {
    try {
      if (folderPath && fs.existsSync(path.join(folderPath, 'agdz_archive_latest.json'))) {
        const content = fs.readFileSync(path.join(folderPath, 'agdz_archive_latest.json'), 'utf8');
        return { success: true, content, filePath: path.join(folderPath, 'agdz_archive_latest.json') };
      }
      const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        title: 'اختر ملف الأرشيف للاستعادة',
        defaultPath: folderPath || undefined,
        filters: [{ name: 'Archive JSON', extensions: ['json'] }],
        properties: ['openFile'],
      });
      if (canceled || !filePaths || filePaths.length === 0) return { success: false, canceled: true };
      const content = fs.readFileSync(filePaths[0], 'utf8');
      return { success: true, content, filePath: filePaths[0] };
    } catch (err) {
      return { success: false, error: err?.message || String(err) };
    }
  });

  ipcMain.handle('archive:openDir', async (_, { folderPath }) => {
    if (folderPath && fs.existsSync(folderPath)) {
      await shell.openPath(folderPath);
      return { success: true };
    }
    return { success: false };
  });
}

app.whenReady().then(() => {
  registerArchiveIpc();
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
