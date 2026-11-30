"use client"

import { useEffect, useState } from "react"
import { deleteDoc, doc } from "firebase/firestore"
import { deleteUser } from "firebase/auth"
import { auth, db } from "@/lib/firebase"
import type { ReviewStatus } from "@/hooks/use-store-review"

interface Props {
  status: ReviewStatus
  reason: string
  justApproved: boolean
  onDismissApproved: () => void
  onLogout: () => void
  onStartAfresh: () => void
}

export function ReviewOverlay({ status, reason, justApproved, onDismissApproved, onLogout, onStartAfresh }: Props) {
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!justApproved) return
    const t = setTimeout(onDismissApproved, 4500)
    return () => clearTimeout(t)
  }, [justApproved, onDismissApproved])

  // Remove the unusable store document and sign-in, then back to step 1 of registration.
  const startAfresh = async () => {
    const user = auth.currentUser
    if (!user) { onStartAfresh(); return }
    setBusy(true)
    try {
      await deleteDoc(doc(db, "stores", user.uid))
      try { await deleteUser(user) } catch { /* sign-in removal is best effort */ }
      onStartAfresh()
    } catch {
      alert("Could not restart. Please check your connection and try again.")
    } finally { setBusy(false) }
  }

  if (status === "pending") {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 px-6 backdrop-blur-md">
        <div className="w-full max-w-sm rounded-2xl bg-card p-6 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-primary/15 text-3xl">⏳</div>
          <h2 className="text-lg font-bold text-card-foreground">Aletwende is reviewing your store</h2>
          <p className="mt-2 text-sm text-muted-foreground">Response is within 24 hours. You will be able to use the app as soon as you are approved.</p>
          <button onClick={onLogout} className="mt-5 text-sm font-medium text-muted-foreground underline">Log out</button>
        </div>
      </div>
    )
  }

  if (status === "rejected") {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 px-6 backdrop-blur-md">
        <div className="w-full max-w-sm rounded-2xl bg-card p-6 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-destructive/15 text-3xl">✕</div>
          <h2 className="text-lg font-bold text-card-foreground">Your store was not approved</h2>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reason</p>
          <p className="mt-1 text-sm text-card-foreground">{reason || "Some of your details could not be verified."}</p>
          <button onClick={startAfresh} disabled={busy} className="mt-5 w-full rounded-xl bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-60">
            {busy ? "Please wait…" : "Start afresh"}
          </button>
          <button onClick={onLogout} className="mt-3 text-sm font-medium text-muted-foreground underline">Log out</button>
        </div>
      </div>
    )
  }

  if (justApproved) {
    return (
      <div className="pointer-events-none fixed inset-0 z-[200] flex items-center justify-center px-6">
        <div className="animate-in zoom-in-95 fade-in duration-300 rounded-2xl bg-card px-8 py-6 text-center shadow-2xl">
          <div className="text-4xl">🥳</div>
          <p className="mt-2 text-lg font-bold text-card-foreground">Your store has been approved</p>
        </div>
      </div>
    )
  }
  return null
}
