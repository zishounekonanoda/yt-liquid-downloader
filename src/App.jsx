import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import './App.css'

const presetQueue = [
  {
    title: '作業用BGMミックス',
    subtitle: 'MP4 / 1080p で待機中',
    progress: 64,
  },
  {
    title: '深夜ラジオ切り抜き',
    subtitle: '情報を取得しています',
    progress: 18,
  },
  {
    title: '環境音アーカイブ',
    subtitle: 'MP3 変換を準備中',
    progress: 82,
  },
]

const qualities = [
  { value: 'best', label: '最高画質' },
  { value: '2160', label: '2160p' },
  { value: '1440', label: '1440p' },
  { value: '1080', label: '1080p' },
  { value: '720', label: '720p' },
]

const statusLabels = {
  idle: '待機中',
  queued: '準備中',
  starting: '開始中',
  running: 'ダウンロード中',
  completed: '完了',
  failed: '失敗',
  error: 'エラー',
}

function App() {
  const [url, setUrl] = useState('')
  const [mode, setMode] = useState('video')
  const [quality, setQuality] = useState('1080')
  const [outputDir, setOutputDir] = useState('')
  const [filename, setFilename] = useState('')
  const [progress, setProgress] = useState(0)
  const [speed, setSpeed] = useState('--')
  const [eta, setEta] = useState('--')
  const [status, setStatus] = useState('idle')
  const [statusText, setStatusText] = useState('URLを入力してください。')
  const [dialog, setDialog] = useState(null)
  const [logs, setLogs] = useState([
    '準備ができました。',
    '保存先を選んでURLを入力してください。',
  ])

  useEffect(() => {
    const shell = typeof window !== 'undefined' ? window.desktop : undefined

    if (!shell) {
      setLogs((current) => ['アプリ連携を確認できませんでした。', ...current])
      return undefined
    }

    return shell.onDownloadEvent((payload) => {
      if (payload.type === 'progress') {
        setProgress(payload.percent ?? 0)
        setSpeed(payload.speed ?? '--')
        setEta(payload.eta ?? '--')
        setStatus('running')
        setStatusText('ダウンロード中です。')
        return
      }

      if (payload.type === 'log') {
        setLogs((current) => [payload.message, ...current].slice(0, 8))
        return
      }

      if (payload.type === 'status') {
        setStatus(payload.stage)
        setStatusText(payload.message)
        setLogs((current) => [payload.message, ...current].slice(0, 8))

        if (payload.stage === 'completed') {
          setProgress(100)
        }

        if (payload.stage === 'failed' || payload.stage === 'error') {
          setProgress(0)
          setDialog({
            title: 'ダウンロードできません',
            message: payload.message,
            detail: payload.detail ?? null,
          })
        }
      }
    })
  }, [])

  const heroLabel = useMemo(() => {
    if (status === 'running') {
      return 'ダウンロード中'
    }
    if (status === 'completed') {
      return 'ダウンロード完了'
    }
    if (status === 'failed' || status === 'error') {
      return '処理を完了できませんでした'
    }
    return 'ダウンロードの準備ができました'
  }, [status])

  const handleDirectoryPick = async () => {
    const shell = typeof window !== 'undefined' ? window.desktop : undefined

    if (!shell) {
      setDialog({
        title: '保存先を選択できません',
        message: 'アプリ連携を確認できないため、保存先を開けません。',
        detail: null,
      })
      return
    }

    try {
      const next = await shell.selectDirectory()
      if (next) {
        setOutputDir(next)
      }
    } catch (error) {
      setDialog({
        title: '保存先を選択できません',
        message: error.message,
        detail: null,
      })
    }
  }

  const handleDownload = async () => {
    const shell = typeof window !== 'undefined' ? window.desktop : undefined

    if (!shell) {
      setStatus('error')
      setStatusText('アプリ版から起動してください。')
      setDialog({
        title: 'ダウンロードできません',
        message: 'アプリ版から起動していないため、ダウンロードを開始できません。',
        detail: null,
      })
      return
    }

    if (!url.trim()) {
      setStatus('error')
      setStatusText('URLを入力してください。')
      setDialog({
        title: 'ダウンロードできません',
        message: 'URLが入力されていないため、ダウンロードを開始できません。',
        detail: null,
      })
      return
    }

    if (!outputDir.trim()) {
      setStatus('error')
      setStatusText('保存先を選択してください。')
      setDialog({
        title: 'ダウンロードできません',
        message: '保存先が選択されていないため、ダウンロードできません。',
        detail: null,
      })
      return
    }

    setProgress(0)
    setSpeed('--')
    setEta('--')
    setStatus('queued')
    setStatusText('ダウンロードを開始しています。')

    try {
      await shell.startDownload({
        url,
        mode,
        quality,
        outputDir,
        filename,
      })
    } catch (error) {
      setStatus('error')
      setStatusText(error.message)
      setLogs((current) => [error.message, ...current].slice(0, 8))
      setDialog({
        title: 'ダウンロードできません',
        message: error.message,
        detail: null,
      })
    }
  }

  const handleCancel = async () => {
    const shell = typeof window !== 'undefined' ? window.desktop : undefined

    if (!shell) {
      return
    }

    await shell.cancelDownload()
    setStatus('idle')
    setStatusText('ダウンロードをキャンセルしました。')
    setProgress(0)
    setSpeed('--')
    setEta('--')
  }

  return (
    <main className="app-shell">
      <svg className="filter-defs" aria-hidden="true">
        <defs>
          <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8be7ff" />
            <stop offset="52%" stopColor="#ffd6ae" />
            <stop offset="100%" stopColor="#ff9a88" />
          </linearGradient>
          <filter id="glass-distortion" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.008 0.02"
              numOctaves="2"
              seed="92"
              result="noise"
            />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="26" />
          </filter>
        </defs>
      </svg>

      <div className="aurora aurora-a" />
      <div className="aurora aurora-b" />
      <div className="mesh mesh-a" />
      <div className="mesh mesh-b" />

      <section className="hero-panel liquid-card">
        <div className="liquid-layer" />
        <motion.div
          className="hero-copy"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
        >
          <span className="eyebrow">Liquid Downloader</span>
          <h1>動画も音声も、きれいに保存。</h1>
          <p>
            URLを貼り付けるだけで、動画や音声をわかりやすく整理しながら保存できます。
            進行状況もその場で確認できます。
          </p>
        </motion.div>

        <motion.div
          className="hero-orb"
          animate={{
            rotate: 360,
            scale: [1, 1.06, 1],
          }}
          transition={{
            rotate: { duration: 22, repeat: Infinity, ease: 'linear' },
            scale: { duration: 6, repeat: Infinity, ease: 'easeInOut' },
          }}
        >
          <div className="hero-orb-core" />
          <div className="hero-orb-ring" />
          <div className="hero-orb-ring delayed" />
        </motion.div>
      </section>

      <section className="dashboard">
        <motion.div
          className="composer liquid-card"
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, delay: 0.1 }}
        >
          <div className="liquid-layer" />
          <div className="panel-header">
            <div>
              <span className="eyebrow">ダウンロード</span>
              <h2>新しく追加</h2>
            </div>
            <span className={`status-pill is-${status}`}>
              {statusLabels[status] ?? status}
            </span>
          </div>

          <label className="field">
            <span>URL</span>
            <input
              type="url"
              placeholder="https://www.youtube.com/watch?v=..."
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
          </label>

          <div className="field-row">
            <label className="field">
              <span>形式</span>
              <div className="segmented">
                <button
                  type="button"
                  className={mode === 'video' ? 'active' : ''}
                  onClick={() => setMode('video')}
                >
                  動画
                </button>
                <button
                  type="button"
                  className={mode === 'audio' ? 'active' : ''}
                  onClick={() => setMode('audio')}
                >
                  音声
                </button>
              </div>
            </label>

            <label className="field">
              <span>画質</span>
              <select value={quality} onChange={(event) => setQuality(event.target.value)}>
                {qualities.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="field">
            <span>ファイル名</span>
            <input
              type="text"
              placeholder="例: 作業用BGM"
              value={filename}
              onChange={(event) => setFilename(event.target.value)}
            />
          </label>

          <label className="field">
            <span>保存先</span>
            <div className="inline-input">
              <input
                type="text"
                placeholder="保存先フォルダを選択"
                value={outputDir}
                onChange={(event) => setOutputDir(event.target.value)}
              />
              <button type="button" className="ghost-button" onClick={handleDirectoryPick}>
                参照
              </button>
            </div>
          </label>

          <div className="action-row">
            <button type="button" className="primary-button" onClick={handleDownload}>
              ダウンロード開始
            </button>
            <button type="button" className="ghost-button" onClick={handleCancel}>
              キャンセル
            </button>
          </div>
        </motion.div>

        <motion.div
          className="telemetry"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, delay: 0.15 }}
        >
          <section className="progress-card liquid-card">
            <div className="liquid-layer" />
            <div className="panel-header">
              <div>
                <span className="eyebrow">進行状況</span>
                <h2>{heroLabel}</h2>
              </div>
            </div>

            <div className="progress-ring">
              <svg viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="42" className="ring-base" />
                <motion.circle
                  cx="60"
                  cy="60"
                  r="42"
                  className="ring-progress"
                  style={{
                    pathLength: progress / 100,
                  }}
                />
              </svg>
              <div>
                <strong>{Math.round(progress)}%</strong>
                <span>{statusText}</span>
              </div>
            </div>

            <div className="metric-row">
              <div>
                <span>速度</span>
                <strong>{speed}</strong>
              </div>
              <div>
                <span>ETA</span>
                <strong>{eta}</strong>
              </div>
            </div>
          </section>

          <section className="queue-card liquid-card">
            <div className="liquid-layer" />
            <div className="panel-header">
              <div>
                <span className="eyebrow">キュー</span>
                <h2>ダウンロード予定</h2>
              </div>
            </div>

            <div className="queue-list">
              {presetQueue.map((item, index) => (
                <motion.article
                  key={item.title}
                  className="queue-item"
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.22 + index * 0.08 }}
                >
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.subtitle}</span>
                  </div>
                  <div className="mini-bar">
                    <span style={{ width: `${item.progress}%` }} />
                  </div>
                </motion.article>
              ))}
            </div>
          </section>

          <section className="log-card liquid-card">
            <div className="liquid-layer" />
            <div className="panel-header">
              <div>
                <span className="eyebrow">ログ</span>
                <h2>実行状況</h2>
              </div>
            </div>

            <AnimatePresence initial={false}>
              <div className="log-list">
                {logs.map((line, index) => (
                  <motion.div
                    key={`${line}-${index}`}
                    className="log-line"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                  >
                    {line}
                  </motion.div>
                ))}
              </div>
            </AnimatePresence>
          </section>
        </motion.div>
      </section>

      <AnimatePresence>
        {dialog ? (
          <motion.div
            className="dialog-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.section
              className="dialog-card liquid-card"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
            >
              <div className="liquid-layer" />
              <div className="dialog-body">
                <span className="eyebrow">エラー</span>
                <h2>{dialog.title}</h2>
                <p>{dialog.message}</p>
                {dialog.detail ? <small>{dialog.detail}</small> : null}
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setDialog(null)}
                >
                  OK
                </button>
              </div>
            </motion.section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </main>
  )
}

export default App
