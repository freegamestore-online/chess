import { useRef, useState } from 'react'
import { GameButton, GameConfirm } from '@freegamestore/games'
import { clearAll, createBackup, parseBackup, restoreBackup } from '../services/backup.ts'
import type { HistoryData } from '../services/history.ts'

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function HistoryBackup({ data, onCleared }: { data: HistoryData; onCleared: () => void }) {
  const [status, setStatus] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const exportFile = async () => {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(await createBackup())], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `chess-history-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setStatus('Export file created.')
    } catch (e) {
      setStatus(`Couldn't export: ${message(e)}`)
    }
  }

  const importFile = async (file: File) => {
    try {
      const backup = parseBackup(await file.text())
      await restoreBackup(backup)
      const { games, puzzleAttempts } = backup.history
      // Survives the reload, which HistoryTab needs to show it
      window.history.replaceState({ notice: `Imported a file with ${games.length} games and ${puzzleAttempts.length} puzzle attempts.` }, '')
      window.location.reload()
    } catch (e) {
      setStatus(`Couldn't import: ${message(e)}`)
    }
  }

  const clear = async () => {
    setConfirmClear(false)
    try {
      await clearAll()
      onCleared()
      setStatus('History cleared.')
    } catch (e) {
      setStatus(`Couldn't clear: ${message(e)}`)
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-3 text-sm text-[var(--muted)]">
      <p>
        {data.games.length} games and {data.puzzleAttempts.length} puzzle attempts are saved in this browser, on this
        device only. Export them to keep a copy or to move to another device.
      </p>

      <div className="flex flex-col items-start gap-1.5">
        <GameButton onClick={exportFile}>Export to a file</GameButton>
        <p className="text-xs">History, solved puzzles, settings and the current game.</p>
      </div>

      <div className="flex flex-col items-start gap-1.5">
        <GameButton variant="secondary" onClick={() => fileRef.current!.click()}>Import from a file</GameButton>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          aria-label="History file to import"
          className="hidden"
          onChange={e => {
            const file = e.target.files?.[0]
            e.target.value = ''  // so the same file can be picked again
            if (file) importFile(file)
          }}
        />
        <p className="text-xs">
          Adds to the history you have here, without duplicates. Your settings are replaced by the ones in the file.
        </p>
      </div>

      <div className="flex flex-col items-start gap-1.5">
        <GameButton variant="danger" onClick={() => setConfirmClear(true)}>Clear history</GameButton>
        <p className="text-xs">Deletes all games, puzzle attempts and solved-puzzle progress.</p>
      </div>

      {status && <p role="status" className="font-semibold text-[var(--ink)]">{status}</p>}

      <GameConfirm
        open={confirmClear}
        title="Clear history?"
        message="This deletes all saved games, puzzle attempts and solved-puzzle progress from this device. It can't be undone. Your settings and the game on the board stay."
        confirmLabel="Clear history"
        variant="danger"
        onConfirm={clear}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  )
}
