"use client"

import { useEffect, useRef, useState } from "react"
import { doc, onSnapshot } from "firebase/firestore"
import { db } from "@/lib/firebase"

export type ReviewStatus = "unknown" | "pending" | "approved" | "rejected"

/**
 * Watches the store document for Aletwende's decision.
 * Stores created before approvals existed have no verificationStatus and are treated as approved.
 */
export function useStoreReview(uid: string | null) {
  const [status, setStatus] = useState<ReviewStatus>("unknown")
  const [reason, setReason] = useState("")
  const [justApproved, setJustApproved] = useState(false)
  const prev = useRef<ReviewStatus>("unknown")

  useEffect(() => {
    prev.current = "unknown"
    setStatus("unknown"); setReason(""); setJustApproved(false)
    if (!uid) return
    return onSnapshot(doc(db, "stores", uid), (snap) => {
      if (!snap.exists()) { setStatus("unknown"); return }
      const d: any = snap.data()
      const raw = String(d.verificationStatus || "approved").toLowerCase()
      const next: ReviewStatus = raw === "pending" ? "pending" : raw === "rejected" ? "rejected" : "approved"
      setStatus(next)
      setReason(d.rejectionReason || "")
      if (next === "approved") {
        const key = `store-approved-popup:${uid}`
        let shown = false
        try { shown = localStorage.getItem(key) === "1" } catch { /* ignore */ }
        const cameFromPending = prev.current === "pending"
        const freshlyApproved = !!d.approvedAt && !shown
        if (cameFromPending || freshlyApproved) {
          setJustApproved(true)
          try { localStorage.setItem(key, "1") } catch { /* ignore */ }
        }
      }
      prev.current = next
    }, () => {})
  }, [uid])

  return { status, reason, justApproved, dismissApproved: () => setJustApproved(false) }
}
