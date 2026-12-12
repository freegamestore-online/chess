import { useState } from 'react'
import { copyToClipboard } from '../services/pgn.ts'

export function CopyPgnButton({ getPgn }: { getPgn: () => string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    if (await copyToClipboard(getPgn())) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="min-h-[2.75rem] rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass)] px-3 py-2 text-xs font-semibold text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]"
    >
      {copied ? 'PGN copied ✓' : 'Copy PGN'}
    </button>
  )
}
