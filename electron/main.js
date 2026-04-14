import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

let mainWindow
let activeDownload = null

const isDev = !app.isPackaged

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 960,
    minWidth: 1180,
    minHeight: 760,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0b1014',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: false,
      nodeIntegration: false,
    },
  })

  if (isDev) {
    mainWindow.loadURL('http://127.0.0.1:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }
}

function emitDownload(event, payload) {
  event.sender.send('download:event', payload)
}

function describeError(error, fallback) {
  const message = error?.message ?? fallback

  if (error?.code === 'ENOENT') {
    return 'yt-dlp が見つからないため、ダウンロードを開始できません。'
  }

  if (message.includes('ffmpeg')) {
    return 'ffmpeg が見つからないため、変換または結合を実行できません。'
  }

  if (message.includes('Unsupported URL')) {
    return 'このURLには対応していないため、ダウンロードできません。'
  }

  return fallback
}

function describeExit(code, detail) {
  if (code === -4058 || detail?.includes('ENOENT')) {
    return {
      message: 'yt-dlp が見つからないため、ダウンロードを開始できません。',
      detail:
        'yt-dlp の場所が見つかりませんでした。PATH を通すか、インストール状態を確認してください。',
    }
  }

  return {
    message: '処理中にエラーが発生したため、ダウンロードできませんでした。',
    detail,
  }
}

function parseProgress(text) {
  const progressMatch = text.match(/\[download\]\s+(\d+(?:\.\d+)?)%/)
  if (!progressMatch) {
    return null
  }

  const speedMatch = text.match(/at\s+([^\s]+\/s)/)
  const etaMatch = text.match(/ETA\s+([0-9:]+)/)

  return {
    type: 'progress',
    percent: Number(progressMatch[1]),
    speed: speedMatch?.[1] ?? null,
    eta: etaMatch?.[1] ?? null,
    raw: text,
  }
}

function buildArgs(options) {
  const requestedName = options.filename?.trim()
  const outputTemplate = requestedName
    ? `${requestedName}.%(ext)s`
    : '%(title)s.%(ext)s'
  const args = [
    options.url,
    '--newline',
    '--progress',
    '--no-warnings',
    '-P',
    options.outputDir,
    '-o',
    outputTemplate,
  ]

  if (options.mode === 'audio') {
    args.push('-x', '--audio-format', 'mp3')
  } else {
    args.push('-f', 'bv*+ba/b')
    args.push('--merge-output-format', 'mp4')
  }

  if (options.quality && options.quality !== 'best') {
    args.push('-S', `res:${options.quality}`)
  }

  return args
}

app.whenReady().then(() => {
  ipcMain.handle('dialog:select-directory', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory', 'createDirectory'],
      })

      if (result.canceled || result.filePaths.length === 0) {
        return null
      }

      return result.filePaths[0]
    } catch (error) {
      throw new Error(describeError(error, '保存先フォルダを開けませんでした。'))
    }
  })

  ipcMain.handle('download:start', async (event, options) => {
    if (activeDownload) {
      throw new Error('別のダウンロードがすでに実行中です。')
    }

    const args = buildArgs(options)
    const child = spawn('yt-dlp', args, {
      windowsHide: true,
    })

    activeDownload = child

    emitDownload(event, {
      type: 'status',
      stage: 'starting',
      message: 'ダウンロードを開始しています。',
      detail: `yt-dlp ${args.join(' ')}`,
    })

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString().trim()
      if (!text) {
        return
      }

      const progress = parseProgress(text)
      if (progress) {
        emitDownload(event, progress)
        return
      }

      emitDownload(event, {
        type: 'log',
        level: 'stdout',
        message: text,
      })
    })

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString().trim()
      if (!text) {
        return
      }

      emitDownload(event, {
        type: 'log',
        level: 'stderr',
        message: text,
      })
    })

    child.on('error', (error) => {
      activeDownload = null
      emitDownload(event, {
        type: 'status',
        stage: 'error',
        message: describeError(error, 'ダウンロードを開始できませんでした。'),
        detail: error.message,
      })
    })

    child.on('close', (code) => {
      activeDownload = null
      const exitDetail = code === 0 ? null : `yt-dlp exited with code ${code}.`
      const exitState = code === 0 ? null : describeExit(code, exitDetail)

      emitDownload(event, {
        type: 'status',
        stage: code === 0 ? 'completed' : 'failed',
        code,
        message: code === 0 ? 'ダウンロードが完了しました。' : exitState.message,
        detail: code === 0 ? null : exitState.detail,
      })
    })

    return { ok: true }
  })

  ipcMain.handle('download:cancel', async () => {
    if (!activeDownload) {
      return { ok: false }
    }

    activeDownload.kill()
    activeDownload = null
    return { ok: true }
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
