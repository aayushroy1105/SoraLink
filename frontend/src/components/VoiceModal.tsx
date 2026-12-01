import React, { useState, useEffect, useRef } from "react"
import { PassengerRequest, RequestCategory, Language, VoicePreviewOutcome } from "../types"
import { translations } from "../utils/translations"
import {
  ALL_CANONICAL_INTENTS,
  INTENT_CATALOG,
  getIntentDisplay,
} from "../data/canonicalData"
import {
  Mic,
  X,
  Check,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Edit3,
  Loader2,
  XCircle,
} from "lucide-react"
import { CategoryIcon } from "./RequestIcons"
import { playSoftTap, playCabinChime } from "../utils/audio"
import { api } from "../services/api"
import { mapBackendRequest } from "../services/payloads"

interface VoiceModalProps {
  isOpen: boolean
  onClose: () => void
  currentLanguage: Language
  onSwitchToTyped?: () => void
  onConfirmed: (request: PassengerRequest) => void
}

type VoiceRecording = {
  stream?: MediaStream
  recorder?: MediaRecorder
  timer?: number
  abort: AbortController
}

function releaseRecording(recording: VoiceRecording) {
  window.clearTimeout(recording.timer)
  recording.stream?.getTracks().forEach((track) => track.stop())
}

export const VoiceModal: React.FC<VoiceModalProps> = ({
  isOpen,
  onClose,
  currentLanguage,
  onSwitchToTyped,
  onConfirmed,
}) => {
  const [isStarting, setIsStarting] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [transcript, setTranscript] = useState("")
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [suggestedCategory, setSuggestedCategory] =
    useState<RequestCategory | null>(null)
  const [confidenceScore, setConfidenceScore] = useState<number>(0)
  const [outcome, setOutcome] = useState<VoicePreviewOutcome>("SUGGESTED")
  const [alternativeIntents, setAlternativeIntents] =
    useState<RequestCategory[]>([])
  const [temperature, setTemperature] = useState<"COLD" | "ROOM_TEMP" | "WARM">(
    "COLD",
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorText, setErrorText] = useState("")
  const [reviewedTranscript, setReviewedTranscript] = useState("")
  const recordingRef = useRef<VoiceRecording | null>(null)
  const confirmingRef = useRef(false)
  const canRecord = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)
  const requiresManualChoice = Boolean(previewId) && transcript.trim() !== reviewedTranscript
  const busy = isStarting || isListening || isProcessing || isSubmitting

  useEffect(() => () => {
    const recording = recordingRef.current
    if (!recording) return
    recordingRef.current = null
    recording.abort.abort()
    if (recording.recorder?.state === "recording") recording.recorder.stop()
    releaseRecording(recording)
  }, [])

  if (!isOpen) return null

  const t = translations[currentLanguage]

  const startRecording = async () => {
    if (recordingRef.current || confirmingRef.current) return
    if (!canRecord) {
      setErrorText("Microphone recording requires HTTPS or localhost and MediaRecorder support.")
      return
    }

    const recording: VoiceRecording = { abort: new AbortController() }
    recordingRef.current = recording
    setIsStarting(true)
    setErrorText("")

    function finish(error = "") {
      releaseRecording(recording)
      if (recordingRef.current !== recording) return
      recordingRef.current = null
      setIsStarting(false)
      setIsListening(false)
      setIsProcessing(false)
      setErrorText(error)
    }

    try {
      recording.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (recordingRef.current !== recording) {
        releaseRecording(recording)
        return
      }
      const recorder = new MediaRecorder(recording.stream)
      recording.recorder = recorder
      const chunks: Blob[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      recorder.onerror = () => finish("Recording failed. Try again or use a request card.")
      recorder.onstop = async () => {
        releaseRecording(recording)
        if (recordingRef.current !== recording) return
        if (!chunks.length) {
          finish("No audio was recorded. Try again or use a request card.")
          return
        }

        setIsListening(false)
        setIsProcessing(true)
        const audio = new Blob(chunks, { type: recorder.mimeType || chunks[0].type })
        const filename = audio.type.includes("mp4") ? "voice.mp4" : "voice.webm"
        recording.timer = window.setTimeout(() => recording.abort.abort(), 45000)
        try {
          const preview = await api.uploadVoiceRequest(audio, filename, recording.abort.signal)
          if (recordingRef.current !== recording) return
          setPreviewId(preview.preview_id)
          setTranscript(preview.transcript)
          setReviewedTranscript(preview.transcript.trim())
          setSuggestedCategory(preview.outcome === "SUGGESTED" ? preview.intent_id ?? null : null)
          setConfidenceScore(preview.confidence)
          setOutcome(preview.outcome)
          setAlternativeIntents(preview.alternatives.map((candidate) => candidate.intent_id))
          const value = preview.attributes.temperature
          setTemperature(value === "WARM" || value === "ROOM_TEMP" ? value : "COLD")
          finish()
        } catch (error) {
          finish(recording.abort.signal.aborted
            ? "Local voice processing timed out. Try again or use a request card."
            : error instanceof Error ? error.message : "The recording could not be processed.")
        }
      }
      recorder.start()
      setIsStarting(false)
      setIsListening(true)
      recording.timer = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop()
      }, 15000)
    } catch {
      finish("Microphone access denied or unavailable. You can type or use request cards.")
    }
  }

  const toggleListening = () => {
    playSoftTap()
    const recorder = recordingRef.current?.recorder
    if (recorder?.state === "recording") recorder.stop()
    else if (!busy) void startRecording()
  }

  const handleSelectAlternative = (category: RequestCategory) => {
    playSoftTap()
    setSuggestedCategory(category)
    setConfidenceScore(0)
    setOutcome("REQUIRES_CHOICE")
    setErrorText("")
  }

  const handleNoneOfThese = async () => {
    playSoftTap()
    if (previewId) {
      try {
        await api.rejectVoiceRequest(previewId)
      } catch {}
    }
    onClose()
    if (onSwitchToTyped) {
      onSwitchToTyped()
    }
  }

  const handleConfirmSend = async () => {
    if (busy || confirmingRef.current || !previewId || !suggestedCategory || !transcript.trim()) return
    confirmingRef.current = true
    setIsSubmitting(true)
    setErrorText("")
    try {
      const result = await api.confirmVoiceRequest(previewId, suggestedCategory, transcript)
      const request = mapBackendRequest(result.request)
      if (suggestedCategory === "water_request") request.attributes = { temperature }
      onConfirmed(request)
      playCabinChime()
      onClose()
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Could not send the request. Try again.")
    } finally {
      confirmingRef.current = false
      setIsSubmitting(false)
    }
  }

  const suggestedMetadata = suggestedCategory
    ? INTENT_CATALOG[suggestedCategory]
    : null
  const isUrgent = suggestedMetadata?.priority === "URGENT"

  const headerSubtext =
    currentLanguage === "ja"
      ? "送信前に内容を確認してください"
      : currentLanguage === "zh"
        ? "發送前確認內容"
        : currentLanguage === "hi"
          ? "भेजने से पहले समीक्षा और पुष्टि करें"
          : currentLanguage === "ta"
            ? "அனுப்புவதற்கு முன் சரிபார்த்து உறுதிப்படுத்தவும்"
            : currentLanguage === "mr"
              ? "पाठवण्यापूर्वी तपासा आणि खात्री करा"
              : "Review & Confirm before submission"

  const switchIntentNotice =
    currentLanguage === "ja"
      ? "このリクエストに変更"
      : currentLanguage === "zh"
        ? "切換至此項目"
        : currentLanguage === "hi"
          ? "इस अनुरोध पर बदलें"
          : currentLanguage === "ta"
            ? "இந்த விருப்பத்திற்கு மாற்றவும்"
            : currentLanguage === "mr"
              ? "या विनंतीवर बदला"
              : "Switch to this intent"

  const getTemperatureLabels = () => {
    switch (currentLanguage) {
      case "ja":
        return { cold: "冷水", room: "常温", warm: "白湯" }
      case "zh":
        return { cold: "冰水", room: "常溫", warm: "溫熱" }
      case "hi":
        return { cold: "ठंडा", room: "सामान्य", warm: "गुनगुना" }
      case "ta":
        return { cold: "குளிர்ந்த", room: "சாதாரண", warm: "வெதுவெதுப்பான" }
      case "mr":
        return { cold: "थंड", room: "सामान्य", warm: "कोमट" }
      default:
        return { cold: "Cold", room: "Room Temp", warm: "Warm" }
    }
  }

  const tempLabels = getTemperatureLabels()

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#202124]/65 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={() => { if (!confirmingRef.current) onClose() }} />

      <div className="relative w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#202124]/10 overflow-hidden z-10 animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#202124]/[0.08] flex items-center justify-between gap-2 bg-[#FAF8F3]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#C8102E] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-[#202124] text-base leading-tight">
                {t.voice.title}
              </h3>
              <p className="text-[11px] text-[#5F6368]">{headerSubtext}</p>
            </div>
          </div>
          <button
            onClick={() => {
              playSoftTap()
              onClose()
            }}
            disabled={isSubmitting}
            aria-label={t.actions.close}
            className="w-11 h-11 -mr-2 inline-flex items-center justify-center rounded-full text-[#5F6368] hover:text-[#202124] hover:bg-[#EDE8DE]/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Microphone tap bar */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#FAF8F3] border border-[#202124]/[0.06]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleListening}
                disabled={isStarting || isProcessing || isSubmitting}
                className={`w-12 h-12 rounded-full flex items-center justify-center text-white shadow-sm transition-all active:scale-95 disabled:opacity-40 cursor-pointer ${
                  isListening
                    ? "bg-[#C8102E] animate-pulse"
                    : isProcessing
                      ? "bg-amber-600"
                      : "bg-[#202124] hover:bg-black"
                }`}
                aria-label={isListening ? "Stop listening" : "Tap to speak"}
              >
                {isProcessing ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>
              <div className="text-xs">
                <span className="font-bold text-[#202124] block">
                  {isProcessing
                    ? "Transcribing with local Whisper AI..."
                    : isListening
                      ? t.voice.listening
                      : t.voice.tapToSpeak}
                </span>
                <span className="text-[#5F6368] text-[11px]">
                  Local Whisper + SetFit AI Pipeline
                </span>
              </div>
            </div>

            {/* Outcome Badge if transcript exists */}
            {suggestedCategory && (
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                  outcome === "SUGGESTED"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : outcome === "REQUIRES_CHOICE"
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-red-50 text-red-800 border-red-200"
                }`}
              >
                {outcome === "SUGGESTED"
                  ? t.voice.outcomeSuggested.split(" ")[0] || "SUGGESTED"
                  : outcome}
              </span>
            )}
          </div>

          {!canRecord && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              Microphone recording is unavailable. Use trusted HTTPS or choose a typed request.
            </div>
          )}

          {errorText && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorText}</span>
            </div>
          )}

          {/* Transcript Field (Editable per Section 13.1 Screen C) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#5F6368]">
                {t.voice.transcriptLabel}
              </label>
              <span className="text-[10px] text-[#80868B]">Editable</span>
            </div>
            <textarea
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value)
                setSuggestedCategory(null)
                setOutcome("REQUIRES_CHOICE")
                setErrorText("")
              }}
              disabled={busy || !previewId}
              maxLength={2000}
              placeholder={t.voice.transcriptPlaceholder}
              rows={2}
              className="w-full p-3 rounded-xl border border-[#202124]/15 bg-white text-sm text-[#202124] focus:outline-hidden focus:ring-2 focus:ring-[#C8102E]/40 leading-relaxed resize-none placeholder:text-[#80868B]"
            />
          </div>

          {/* Empty Prompt when no transcript yet */}
          {!transcript.trim() && (
            <div className="p-6 text-center rounded-2xl bg-[#FAF8F3] border border-dashed border-[#202124]/10 text-xs text-[#5F6368] space-y-2">
              <p>{t.voice.emptyPrompt}</p>
              {onSwitchToTyped && (
                <button
                  type="button"
                  onClick={() => {
                    playSoftTap()
                    onClose()
                    onSwitchToTyped()
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8102E] hover:underline cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t.typedButton}</span>
                </button>
              )}
            </div>
          )}

          {/* Low Confidence / Unmatched Voice Banner */}
          {!suggestedCategory && transcript.trim() && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
              <div className="flex items-center gap-2 font-bold text-xs">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {currentLanguage === "hi"
                    ? "अनुरोध का सीधा मिलान नहीं हो सका — कृपया नीचे दिए गए विकल्पों में से चुनें:"
                    : currentLanguage === "ja"
                      ? "リクエストを特定できませんでした。以下からお選びください："
                      : "Could not match exact intent — please choose an option below or type:"}
                </span>
              </div>
            </div>
          )}

          {requiresManualChoice && transcript.trim() && (
            <label className="block text-xs font-semibold text-[#202124]">
              Choose a request for the edited transcript
              <select
                value={suggestedCategory ?? ""}
                onChange={(event) => handleSelectAlternative(event.target.value as RequestCategory)}
                disabled={busy}
                className="mt-1 w-full rounded-xl border border-[#202124]/15 p-2.5"
              >
                <option value="" disabled>Select a request</option>
                {ALL_CANONICAL_INTENTS.map((category) => (
                  <option key={category} value={category}>
                    {getIntentDisplay(category, currentLanguage).label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Suggested Intent Card (Only shown when an intent was detected) */}
          {suggestedCategory && (
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5F6368] block">
                {t.voice.suggestedIntent}
              </span>

              <div className="p-4 rounded-2xl bg-[#FAF8F3] border border-[#202124]/10 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white border border-[#202124]/10 flex items-center justify-center text-[#C8102E] shrink-0">
                      <CategoryIcon category={suggestedCategory} size={22} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-sm sm:text-base text-[#202124]">
                          {getIntentDisplay(suggestedCategory, currentLanguage).label}
                        </h4>
                        {isUrgent ? (
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-900 border border-red-300 text-[10px] font-bold">
                            {t.priorities.URGENT}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-stone-100 text-[#5F6368] border border-stone-200 text-[10px] font-semibold">
                            {t.priorities.ROUTINE}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5F6368] mt-0.5">
                        {getIntentDisplay(suggestedCategory, currentLanguage).description}
                      </p>
                    </div>
                  </div>

                  {confidenceScore > 0 && <div className="text-right shrink-0">
                    <span className="text-[10px] text-[#80868B] block uppercase tracking-wider">
                      {t.voice.confidence}
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-700">
                      {Math.round(confidenceScore * 100)}%
                    </span>
                  </div>}
                </div>

                {/* Attributes (e.g. Temperature for water) */}
                {suggestedCategory === "water_request" && (
                  <div className="pt-2 border-t border-[#202124]/[0.06] flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[#5F6368]">
                      {t.voice.attributes}:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[
                        { id: "COLD", label: tempLabels.cold },
                        { id: "ROOM_TEMP", label: tempLabels.room },
                        { id: "WARM", label: tempLabels.warm },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            playSoftTap()
                            setTemperature(opt.id as any)
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            temperature === opt.id
                              ? "bg-[#C8102E] text-white"
                              : "bg-white border border-[#202124]/10 text-[#5F6368] hover:bg-stone-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Up to Two Candidate Alternative Intents (Section 13.1 Screen C) */}
          {!requiresManualChoice && (alternativeIntents.length > 0 || previewId) && (
            <div className="space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5F6368] block">
                {t.voice.alternatives}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {alternativeIntents.filter((alt) => alt !== suggestedCategory).map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    disabled={busy}
                    onClick={() => handleSelectAlternative(alt)}
                    className="p-2.5 rounded-xl border border-[#202124]/10 hover:border-[#202124]/20 hover:bg-[#FAF8F3] text-left transition-all flex items-center gap-2.5 cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-stone-100 flex items-center justify-center text-[#202124] shrink-0">
                      <CategoryIcon category={alt} size={15} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[#202124] block truncate">
                        {getIntentDisplay(alt, currentLanguage).label}
                      </span>
                      <span className="text-[10px] text-[#80868B] block truncate">
                        {switchIntentNotice}
                      </span>
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleNoneOfThese}
                  className="p-2.5 rounded-xl border border-dashed border-[#202124]/20 hover:bg-[#FAF8F3] text-left transition-all flex items-center gap-2 cursor-pointer col-span-full"
                >
                  <XCircle className="w-4 h-4 text-[#80868B] shrink-0" />
                  <span className="text-xs font-semibold text-[#5F6368]">
                    {currentLanguage === "ja"
                      ? "該当なし（手動で選択）"
                      : currentLanguage === "zh"
                        ? "皆非（手動選擇）"
                        : currentLanguage === "hi"
                          ? "इनमें से कोई नहीं (कार्ड चुनें)"
                          : currentLanguage === "ta"
                            ? "இவை எதுவுமில்லை"
                            : currentLanguage === "mr"
                              ? "यापैकी काहीही नाही"
                              : "None of these (Select manually)"}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Primary Action Buttons */}
          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playSoftTap()
                onClose()
              }}
              disabled={isSubmitting}
              className="w-1/3 min-h-12 px-4 rounded-xl border border-[#202124]/15 font-semibold text-xs text-[#202124] hover:bg-stone-50 transition-colors cursor-pointer"
            >
              {t.actions.cancel}
            </button>

            <button
              type="button"
              disabled={
                busy || !previewId || !suggestedCategory || !transcript.trim()
              }
              onClick={handleConfirmSend}
              className="w-2/3 min-h-12 px-4 rounded-xl bg-[#C8102E] hover:bg-[#B00E28] active:bg-[#8F0A20] disabled:opacity-40 text-white font-semibold text-xs tracking-wide shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{t.voice.submitting}</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t.voice.confirmSend}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
