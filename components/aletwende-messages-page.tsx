"use client"

import { useState } from "react"
import { ChevronLeft } from "lucide-react"
import type { StoreNotification } from "@/hooks/use-store-notifications"

const when = (ms: number) => {
  if (!ms) return ""
  const d = new Date(ms)
  return `${d.toLocaleDateString(undefined, { day: "numeric", month: "short" })} · ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
}

interface Props {
  items: StoreNotification[]
  onBack: () => void
  onOpened: () => void
  onReply: (id: string, text: string) => Promise<void>
}

export function AletwendeMessagesPage({ items, onBack, onOpened, onReply }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  // Opening this page (from Notifications or Settings) clears the badges.
  useStateOnce(onOpened)

  return (
    <div className="flex h-full flex-col bg-background">
      <header className="shrink-0 border-b border-border bg-card px-4 pb-4 pt-5">
        <div className="flex items-center gap-3">
          <button onClick={onBack} aria-label="Go back" className="text-card-foreground"><ChevronLeft className="size-6" /></button>
          <h1 className="text-2xl font-bold text-card-foreground">Aletwende Messages</h1>
        </div>
      </header>
      <main className="flex-1 overflow-y-auto px-4 py-4 scrollbar-hide">
        <div className="flex flex-col gap-3">
          {items.length === 0 && <p className="py-16 text-center text-muted-foreground">No messages from Aletwende yet.</p>}
          {items.map((n) => (
            <article key={n.id} className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <h2 className="text-sm font-bold text-card-foreground">{n.title}</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{n.body}</p>
              <p className="mt-2 text-[11px] text-muted-foreground/70">{when(n.createdAtMs)}</p>
              {n.reply ? (
                <div className="mt-3 rounded-lg bg-primary/10 p-3">
                  <p className="text-[11px] font-semibold text-primary">Your reply</p>
                  <p className="mt-1 text-sm text-card-foreground">{n.reply.text}</p>
                </div>
              ) : n.replyAllowed ? (
                <div className="mt-3">
                  <textarea
                    value={drafts[n.id] || ""}
                    onChange={(e) => setDrafts((p) => ({ ...p, [n.id]: e.target.value }))}
                    maxLength={500}
                    placeholder="Reply once to Aletwende…"
                    className="min-h-[70px] w-full rounded-lg border border-border bg-background p-3 text-sm"
                  />
                  <button
                    disabled={!(drafts[n.id] || "").trim() || busy === n.id}
                    onClick={async () => { setBusy(n.id); try { await onReply(n.id, drafts[n.id]) } catch {} setBusy(null) }}
                    className="mt-2 w-full rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
                  >
                    {busy === n.id ? "Sending…" : "Send (only once)"}
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </main>
    </div>
  )
}

import { useEffect } from "react"
function useStateOnce(fn: () => void) {
  // run on mount and again whenever new items arrive while the page is open (parent re-renders with a fresh fn)
  useEffect(() => { fn() }, [fn])
}
