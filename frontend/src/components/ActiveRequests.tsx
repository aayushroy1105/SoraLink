import { newestRequestFirst } from "../services/payloads"
import React, { useEffect, useRef, useState } from "react"
import { PassengerRequest, Language, RequestStatus } from "../types"
import { translations } from "../utils/translations"
import { CategoryIcon } from "./RequestIcons"
import { getIntentDisplay, getLocalizedCrewReply } from "../data/canonicalData"
import {
  Clock,
  ChevronDown,
  ChevronUp,
  XCircle,
  Volume2,
  UserCheck,
  Check,
} from "lucide-react"
import { selectLocalSpeechVoice, playSoftTap } from "../utils/audio"

const speechLocales: Record<Language, string> = {
  en: "en-US", ja: "ja-JP", zh: "zh-TW", hi: "hi-IN", ta: "ta-IN", mr: "mr-IN",
}

interface ActiveRequestsProps {
  requests: PassengerRequest[]
  currentLanguage: Language
  onCancelRequest: (id: string) => Promise<void>
}

export const ActiveRequests: React.FC<ActiveRequestsProps> = ({
  requests,
  currentLanguage,
  onCancelRequest,
}) => {
  const t = translations[currentLanguage]
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [playback, setPlayback] = useState<{ id: string; phase: "starting" | "playing" } | null>(null)
  const [speechError, setSpeechError] = useState<{ id: string; message: string } | null>(null)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const speechTimer = useRef<number | undefined>(undefined)
  const voicesRef = useRef<SpeechSynthesisVoice[]>([])
  const cancellingRef = useRef(new Set<string>())
  const [cancelling, setCancelling] = useState<string[]>([])
  const [cancelError, setCancelError] = useState<{ id: string; message: string } | null>(null)

  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth) return
    const refreshVoices = () => { voicesRef.current = synth.getVoices() }
    synth.addEventListener("voiceschanged", refreshVoices)
    refreshVoices()
    return () => {
      synth.removeEventListener("voiceschanged", refreshVoices)
      window.clearTimeout(speechTimer.current)
      if (utteranceRef.current) {
        utteranceRef.current = null
        synth.cancel()
      }
    }
  }, [])

  useEffect(() => {
    window.clearTimeout(speechTimer.current)
    if (utteranceRef.current) {
      utteranceRef.current = null
      window.speechSynthesis.cancel()
    }
    setPlayback(null)
    setSpeechError(null)
  }, [currentLanguage])

  const cancelRequest = async (id: string) => {
    if (cancellingRef.current.has(id)) return
    cancellingRef.current.add(id)
    setCancelling([...cancellingRef.current])
    setCancelError(null)
    playSoftTap()
    try {
      await onCancelRequest(id)
    } catch (error) {
      setCancelError({ id, message: error instanceof TypeError ? t.actions.cancelFailed
        : error instanceof Error ? error.message : t.actions.cancelFailed })
    } finally {
      cancellingRef.current.delete(id)
      setCancelling([...cancellingRef.current])
    }
  }

  const displayRequests = [...requests].sort(newestRequestFirst)

  const formatTime = (ts: number) => {
    const date = new Date(ts)
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  }

  // Canonical status config strictly conforming to Section 7.4
  const getStatusBadge = (status: RequestStatus) => {
    switch (status) {
      case "PENDING":
        return {
          label: t.statuses.PENDING.title,
          badgeClass: "bg-cabin-amber-50 text-cabin-amber-900 border-cabin-amber-200",
          dotClass: "bg-amber-500 animate-pulse",
          icon: <Clock className="w-3.5 h-3.5 text-cabin-amber-700" />,
        }
      case "ACKNOWLEDGED":
        return {
          label: t.statuses.ACKNOWLEDGED.title,
          badgeClass: "bg-cabin-blue-50 text-cabin-blue-900 border-cabin-blue-200",
          dotClass: "bg-blue-600",
          icon: <UserCheck className="w-3.5 h-3.5 text-cabin-blue-700" />,
        }
      case "COMPLETED":
        return {
          label: t.statuses.COMPLETED.title,
          badgeClass: "bg-cabin-emerald-50 text-cabin-emerald-900 border-cabin-emerald-200",
          dotClass: "bg-emerald-600",
          icon: <Check className="w-3.5 h-3.5 text-cabin-emerald-700" />,
        }
      case "CANCELLED":
        return {
          label: t.statuses.CANCELLED.title,
          badgeClass: "bg-cabin-stone-100 text-subtle border-cabin-stone-200",
          dotClass: "bg-stone-400",
          icon: <XCircle className="w-3.5 h-3.5 text-subtle" />,
        }
    }
  }

  const handleSpeakReply = (id: string, text: string, language: Language) => {
    const synth = window.speechSynthesis
    const sameReply = playback?.id === id
    setSpeechError(null)
    window.clearTimeout(speechTimer.current)

    if (utteranceRef.current) {
      utteranceRef.current = null
      synth.cancel()
    }
    setPlayback(null)
    if (sameReply) return

    if (!synth || typeof SpeechSynthesisUtterance !== "function") {
      setSpeechError({ id, message: t.actions.noReplyVoice })
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = speechLocales[language]
    utterance.rate = 0.95
    if (!selectLocalSpeechVoice(utterance, voicesRef.current.length ? voicesRef.current : synth.getVoices())) {
      setSpeechError({ id, message: t.actions.noReplyVoice })
      return
    }

    const finish = (failed = false) => {
      if (utteranceRef.current !== utterance) return
      utteranceRef.current = null
      window.clearTimeout(speechTimer.current)
      setPlayback(null)
      if (failed) setSpeechError({ id, message: t.actions.replyAudioFailed })
    }
    utterance.onstart = () => {
      if (utteranceRef.current !== utterance) return
      window.clearTimeout(speechTimer.current)
      setPlayback({ id, phase: "playing" })
    }
    utterance.onend = () => finish()
    utterance.onerror = () => finish(true)
    utteranceRef.current = utterance
    setPlayback({ id, phase: "starting" })
    speechTimer.current = window.setTimeout(() => {
      finish(true)
      synth.cancel()
    }, 5000)
    try {
      // Keep speak() in the tap handler for mobile browser user activation.
      synth.speak(utterance)
    } catch {
      finish(true)
    }
  }

  const crewReplyHeading =
    currentLanguage === "ja"
      ? "客室乗務員からの応答"
      : currentLanguage === "zh"
        ? "空服員回覆"
        : currentLanguage === "hi"
          ? "केबिन क्रू उत्तर"
          : currentLanguage === "ta"
            ? "பணிப்பாளர் பதில்"
            : currentLanguage === "mr"
              ? "केबिन क्रू उत्तर"
              : "Cabin Attendant Reply"

  const noteHeading =
    currentLanguage === "ja"
      ? "メモ / 認識内容"
      : currentLanguage === "zh"
        ? "備註 / 內容"
        : currentLanguage === "hi"
          ? "टिप्पणी / विवरण"
          : currentLanguage === "ta"
            ? "குறிப்பு / விவரம்"
            : currentLanguage === "mr"
              ? "नोंद / तपशील"
              : "Note / Details"

  const noCancellationNotice =
    currentLanguage === "ja"
      ? "担当乗務員が対応中のため、取り消しはできません。"
      : currentLanguage === "zh"
        ? "空服員已受理，無法取消。"
        : currentLanguage === "hi"
          ? "क्रू सदस्य द्वारा स्वीकृत — अब रद्द नहीं किया जा सकता।"
          : currentLanguage === "ta"
            ? "பணிப்பாளர் ஏற்றுக்கொண்டார் — இனி ரத்து செய்ய முடியாது."
            : currentLanguage === "mr"
              ? "कर्मचाऱ्यांनी स्वीकारले — आता रद्द करता येणार नाही."
              : "Assigned to cabin attendant — cancellation no longer eligible."

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <h2 className="font-['Noto_Serif_JP',serif] font-bold text-base sm:text-lg text-ink">
            {t.activeRequestsHeading}
          </h2>
          {displayRequests.length > 0 && (
            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-surface border border-line/10 text-xs font-semibold text-ink shadow-2xs">
              {displayRequests.length}
            </span>
          )}
        </div>
      </div>

      {displayRequests.length === 0 ? (
        <div className="p-8 rounded-3xl bg-surface border border-line/[0.06] text-center shadow-xs">
          <div className="w-12 h-12 rounded-full bg-page border border-line/[0.08] flex items-center justify-center mx-auto mb-2 text-muted">
            <Clock className="w-6 h-6 text-muted" />
          </div>
          <p className="text-sm font-bold text-ink">
            {t.noActiveRequests}
          </p>
          <p className="text-xs text-muted mt-1 max-w-sm mx-auto leading-relaxed">
            {t.noActiveRequestsSub}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayRequests.map((req) => {
            const isExpanded = expandedId === req.id
            const statusConfig = getStatusBadge(req.status)
            const statusText = t.statuses[req.status]
            const isUrgent = req.priority === "URGENT"
            const canCancel = req.status === "PENDING" && !req.id.startsWith("req_")
            const reply = getLocalizedCrewReply(req, currentLanguage)
            const replyPlayback = playback?.id === req.id ? playback.phase : null
            const playbackLabel = replyPlayback === "starting" ? t.actions.startingReply
              : replyPlayback === "playing" ? t.actions.stopReply : t.actions.hearReply

            // Dynamic localized category title for all 15 intents
            const display = req.intent_id ? getIntentDisplay(req.intent_id, currentLanguage) : null
            const localizedTitle = display?.label ?? req.title

            return (
              <div
                key={req.id}
                className="rounded-2xl bg-surface border border-line/[0.08] shadow-xs overflow-hidden transition-all duration-200 hover:border-line/20"
              >
                {/* Header tap target */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    playSoftTap()
                    setExpandedId(isExpanded ? null : req.id)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      playSoftTap()
                      setExpandedId(isExpanded ? null : req.id)
                    }
                  }}
                  className="p-3.5 sm:p-4 flex flex-col min-[480px]:flex-row min-[480px]:items-center justify-between gap-3 cursor-pointer select-none"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-page border border-line/[0.06] flex items-center justify-center text-ink shrink-0 mt-0.5 sm:mt-0">
                      <CategoryIcon
                        category={
                          req.category ||
                          req.intent_id as any ||
                          "water_request"
                        }
                        size={20}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-ink break-words">
                          {localizedTitle}
                        </span>

                        {isUrgent && (
                          <span className="px-1.5 py-0.2 rounded-full bg-cabin-red-100 text-cabin-red-900 border border-cabin-red-200 text-[9px] font-bold">
                            {t.priorities.URGENT}
                          </span>
                        )}
                      </div>

                      {/* Attributes */}
                      {Object.keys(req.attributes).length > 0 && (
                        <p className="text-xs text-muted mt-0.5 break-words">
                          {Object.entries(req.attributes)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(", ")}
                        </p>
                      )}

                      <div className="flex items-center gap-2 mt-1 text-[10px] text-subtle">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatTime(req.created_at_ms)}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between min-[480px]:justify-end gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${statusConfig.badgeClass}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${statusConfig.dotClass}`}
                      />
                      <span>{statusConfig.label}</span>
                    </span>

                    <button
                      type="button"
                      className="w-11 h-11 inline-flex items-center justify-center rounded-lg text-muted hover:text-ink hover:bg-page cursor-pointer"
                      aria-label={isExpanded ? "Collapse" : "Expand"}
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Details (Screen D Details) */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-line/[0.06] bg-page/60 text-xs animate-in slide-in-from-top-2 duration-150 space-y-3">
                    {/* Status Explanation Card */}
                    <div className="p-3 rounded-xl bg-surface border border-line/[0.06] shadow-2xs">
                      <div className="flex items-center gap-1.5 font-bold text-ink text-xs">
                        {statusConfig.icon}
                        <span>{statusText.title}</span>
                      </div>
                      <p className="text-[11px] text-muted mt-1 leading-relaxed">
                        {statusText.desc}
                      </p>
                    </div>

                    {/* Passenger Note if present */}
                    {req.notes && (
                      <div className="p-3 rounded-xl bg-surface border border-line/[0.06]">
                        <span className="text-[10px] font-semibold text-subtle uppercase tracking-wider block mb-0.5">
                          {noteHeading}
                        </span>
                        <p className="text-xs text-ink italic">
                          “{req.notes}”
                        </p>
                      </div>
                    )}

                    {/* Crew Reply Section (Master Implementation Plan Section 13.4) */}
                    {reply.text && (
                      <div className="p-3.5 rounded-xl bg-surface border border-line/10 shadow-2xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-accent flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{crewReplyHeading}</span>
                          </span>

                          {/* Read-Aloud Button */}
                          <button
                            type="button"
                            onClick={() => { if (reply.text) handleSpeakReply(req.id, reply.text, reply.language) }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                              replyPlayback
                                ? "bg-[#C8102E] text-white animate-pulse"
                                : "bg-page hover:bg-cabin-stone-200 text-ink border border-line/10"
                            }`}
                            aria-label={replyPlayback ? t.actions.stopReply : t.actions.hearReply}
                            aria-pressed={Boolean(replyPlayback)}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{playbackLabel}</span>
                          </button>
                        </div>

                        <p className="text-xs text-ink font-medium italic leading-relaxed">
                          “{reply.text}”
                        </p>
                        {speechError?.id === req.id && (
                          <p role="status" className="text-xs text-muted">{speechError.message}</p>
                        )}
                      </div>
                    )}

                    {/* Cancellation Controls per Section 7.5 */}
                    <div className="flex items-center justify-between pt-1 gap-2 flex-wrap">
                      {canCancel ? (
                        <button
                          type="button"
                          disabled={cancelling.includes(req.id)}
                          aria-busy={cancelling.includes(req.id)}
                          onClick={() => void cancelRequest(req.id)}
                          className="px-3 min-h-11 rounded-lg border border-line/15 hover:border-cabin-red-300 hover:bg-cabin-red-50 text-cabin-red-700 font-semibold text-xs transition-colors flex items-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{t.actions.cancel}</span>
                        </button>
                      ) : req.status === "ACKNOWLEDGED" ? (
                        <span className="text-[11px] text-subtle italic">
                          {noCancellationNotice}
                        </span>
                      ) : null}
                    </div>
                    {cancelError?.id === req.id && <p role="alert" className="text-xs text-cabin-red-700">{cancelError.message}</p>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
