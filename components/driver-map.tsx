"use client"

import { useEffect, useRef, useState } from "react"
import * as maplibregl from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import polyline from "@mapbox/polyline"
import { onValue, ref } from "firebase/database"
import { rtdb } from "@/lib/firebase"
import { X } from "lucide-react"
import {
  buildRoute, projectOnRoute, pointAt, bearingAt, sliceFrom, turnToward, metersBetween, bearingBetween,
  type RouteModel, type LngLat,
} from "@/lib/route-follow"

interface Props {
  driverId: string
  encodedPolyline?: string | null
  store: { lat: number; lng: number } | null
  title: string
  subtitle?: string
  onClose: () => void
}

const STYLE = "https://tiles.openfreemap.org/styles/liberty"
const LUSAKA: LngLat = [28.2833, -15.4167]

const emptyLine = (): GeoJSON.Feature<GeoJSON.LineString> => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [] } })

export default function DriverMap({ driverId, encodedPolyline, store, title, subtitle, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const carRef = useRef<maplibregl.Marker | null>(null)
  const routeRef = useRef<RouteModel | null>(null)
  const sCur = useRef(0)
  const sTarget = useRef(0)
  const freeTarget = useRef<LngLat | null>(null)
  const freePos = useRef<LngLat | null>(null)
  const heading = useRef(0)
  const placed = useRef(false)
  const lastTrim = useRef(0)
  const [ready, setReady] = useState(false)
  const [hasRoute, setHasRoute] = useState(true)

  // ---- map ----
  useEffect(() => {
    if (!box.current) return
    const map = new maplibregl.Map({
      container: box.current,
      style: STYLE,
      center: store ? [store.lng, store.lat] : LUSAKA,
      zoom: 14,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    map.on("load", () => {
      map.addSource("route", { type: "geojson", data: emptyLine() })
      map.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 9 } })
      map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#1a73e8", "line-width": 5 } })
      setReady(true)
    })
    if (store) {
      const el = document.createElement("div")
      el.style.cssText = "width:38px;height:38px;border-radius:50%;background:#fff;border:3px solid #1a73e8;display:flex;align-items:center;justify-content:center;font-size:20px;box-shadow:0 2px 8px rgba(0,0,0,.3)"
      el.textContent = "🏪"
      new maplibregl.Marker({ element: el }).setLngLat([store.lng, store.lat]).addTo(map)
    }
    const car = document.createElement("img")
    car.src = "/cars/acarb.png"
    car.style.cssText = "width:34px;height:auto;pointer-events:none"
    carRef.current = new maplibregl.Marker({ element: car, rotationAlignment: "map", pitchAlignment: "map" })
    return () => { map.remove(); mapRef.current = null; carRef.current = null; placed.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- route line (full route; trimmed to the vehicle as it moves) ----
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    if (!encodedPolyline) { routeRef.current = null; setHasRoute(false); return }
    try {
      const pts: LngLat[] = polyline.decode(encodedPolyline).map(([lat, lng]) => [lng, lat] as LngLat)
      if (pts.length < 2) { setHasRoute(false); return }
      routeRef.current = buildRoute(pts)
      setHasRoute(true)
      sCur.current = 0; sTarget.current = 0; placed.current = false
      ;(map.getSource("route") as maplibregl.GeoJSONSource).setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts } })
      const b = new maplibregl.LngLatBounds(pts[0], pts[0])
      pts.forEach((p) => b.extend(p))
      if (store) b.extend([store.lng, store.lat])
      map.fitBounds(b, { padding: { top: 110, bottom: 90, left: 50, right: 50 }, maxZoom: 17, duration: 0 })
    } catch { setHasRoute(false) }
  }, [encodedPolyline, ready, store])

  // ---- live driver position ----
  useEffect(() => {
    if (!ready || !driverId) return
    const r = ref(rtdb, `driver_locations/${driverId}`)
    return onValue(r, (snap) => {
      const v = snap.val()
      if (!v?.l || !Array.isArray(v.l) || v.l.length < 2) return
      const lat = Number(v.l[0]); const lng = Number(v.l[1])
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
      const route = routeRef.current
      if (route) {
        const p = projectOnRoute(route, lng, lat, sCur.current, 500)
        if (p.off <= 40) {
          freeTarget.current = null
          if (!placed.current) { sCur.current = p.s; sTarget.current = p.s }
          else sTarget.current = Math.max(sTarget.current, p.s)
          return
        }
      }
      freeTarget.current = [lng, lat]
      if (!freePos.current) freePos.current = [lng, lat]
    })
  }, [ready, driverId])

  // ---- animation: move along the route, face the road ahead, trim the line behind ----
  useEffect(() => {
    if (!ready) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(now - last, 100)
      last = now
      const map = mapRef.current; const car = carRef.current
      if (!map || !car) return
      const route = routeRef.current
      if (route && !freeTarget.current) {
        const gap = sTarget.current - sCur.current
        if (!placed.current || gap > 80) sCur.current = sTarget.current
        else sCur.current += gap * (1 - Math.exp(-dt / 1200))
        const pos = pointAt(route, sCur.current)
        const want = bearingAt(route, sCur.current, 18)
        if (!Number.isNaN(want)) heading.current = turnToward(heading.current, want, 0.25 * dt)
        car.setLngLat(pos).setRotation(heading.current)
        if (!placed.current) { car.addTo(map); placed.current = true }
        if (now - lastTrim.current > 90) {
          lastTrim.current = now
          const src = map.getSource("route") as maplibregl.GeoJSONSource | undefined
          src?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: sliceFrom(route, sCur.current) } })
        }
      } else if (freeTarget.current) {
        const t = freeTarget.current
        const p = freePos.current ?? t
        const k = 1 - Math.exp(-dt / 900)
        const np: LngLat = [p[0] + (t[0] - p[0]) * k, p[1] + (t[1] - p[1]) * k]
        if (metersBetween(p[1], p[0], t[1], t[0]) > 4) heading.current = turnToward(heading.current, bearingBetween(p[1], p[0], t[1], t[0]), 0.25 * dt)
        freePos.current = np
        car.setLngLat(np).setRotation(heading.current)
        if (!placed.current) { car.addTo(map); placed.current = true }
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ready])

  return (
    <div className="fixed inset-0 z-[150] bg-background">
      <div ref={box} className="absolute inset-0" />
      <div className="absolute left-0 right-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/50 to-transparent px-4 pb-6 pt-5">
        <div className="min-w-0 text-white">
          <p className="truncate text-base font-bold">{title}</p>
          {subtitle && <p className="truncate text-xs opacity-90">{subtitle}</p>}
        </div>
        <button onClick={onClose} aria-label="Close map" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-black shadow-lg">
          <X className="size-5" />
        </button>
      </div>
      {!hasRoute && (
        <div className="absolute bottom-6 left-4 right-4 rounded-xl bg-card p-3 text-center text-xs text-muted-foreground shadow-lg">
          The route line is not available yet. The driver&apos;s position still updates live.
        </div>
      )}
    </div>
  )
}
