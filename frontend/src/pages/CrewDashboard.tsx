import React, { useState, useEffect } from "react"
import {
  PassengerRequest,
  Language,
  RequestStatus,
  PABroadcast,
} from "../types"
import { translations } from "../utils/translations"
import { APPROVED_PA_CARDS, getLocalizedCrewReply } from "../data/canonicalData"
import { newestRequestFirst } from "../services/payloads"
import { CabinMap } from "../components/CabinMap"
import { CrewReplyModal } from "../components/CrewReplyModal"
import { CategoryIcon } from "../components/RequestIcons"
import { generateMultilingualAnnouncement } from "../utils/paTranslation"
import {
  Megaphone,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Send,
  XCircle,
  Timer,
  Filter,
  Search,
  X,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Sparkles,
  Layers,
} from "lucide-react"
import { selectLocalSpeechVoice, playSoftTap, playCabinChime } from "../utils/audio"
import { api } from "../services/api"

type AnnouncementRecording = {
  abort: AbortController
  stream?: MediaStream
  recorder?: MediaRecorder
  timer?: number
  deadline?: number
}

function releaseMicrophone(recording: AnnouncementRecording) {
  window.clearInterval(recording.timer)
  window.clearTimeout(recording.deadline)
  recording.stream?.getTracks().forEach(track => track.stop())
}

interface CrewDashboardProps {
  currentLanguage: Language
  requests: PassengerRequest[]
  activeBroadcast: PABroadcast | null
  onAcknowledgeRequest: (id: string) => void
  onCompleteRequest: (id: string) => void
  onSendReplyToRequest: (id: string, replyId: string) => void
  onStartBroadcast: (cardId: string, durationSeconds: number) => void
  onStartCustomBroadcast?: (data: {
    title_en?: string
    text_en: string
    title_ja?: string
    text_ja?: string
    title_zh?: string
    text_zh?: string
    title_hi?: string
    text_hi?: string
    title_ta?: string
    text_ta?: string
    title_mr?: string
    text_mr?: string
    category?: string
    duration_seconds?: number
  }) => void
  onEndBroadcast: () => void
  onLogout?: () => void
}

export const CrewDashboard: React.FC<CrewDashboardProps> = ({
  currentLanguage,
  requests,
  activeBroadcast,
  onAcknowledgeRequest,
  onCompleteRequest,
  onSendReplyToRequest,
  onStartBroadcast,
  onStartCustomBroadcast,
  onEndBroadcast,
}) => {
  const t = translations[currentLanguage]

  // Filter state
  const [statusFilter, setStatusFilter] = useState<RequestStatus | null>(null)
  const [seatSearch, setSeatSearch] = useState("")
  const seatSearchRef = React.useRef<HTMLInputElement>(null)

  const [selectedSeat, setSelectedSeat] = useState<string | null>(null)
  const queueRef = React.useRef<HTMLElement>(null)

  const showSeatRequests = (seat: string) => {
    setSelectedSeat(seat)
    setSeatSearch(seat)
    setStatusFilter(null)
    queueRef.current?.scrollIntoView({ block: "start" })
  }

  // PA Mode state: "card" (approved preset) vs "record" (spoken/custom voice broadcast)
  const [paMode, setPaMode] = useState<"card" | "record">("card")

  // Approved Card Form state
  const [selectedPaCardId, setSelectedPaCardId] = useState<string>(
    APPROVED_PA_CARDS[0].pa_card_id,
  )
  const [selectedDuration, setSelectedDuration] = useState<number>(180)

  // Voice Recording Form state
  const [recordingPhase, setRecordingPhase] = useState<"idle" | "starting" | "recording" | "transcribing">("idle")
  const [recordingError, setRecordingError] = useState("")
  const isRecording = recordingPhase === "recording"
  const recordingBusy = recordingPhase !== "idle"
  const [recordTimerSeconds, setRecordTimerSeconds] = useState<number>(0)
  const [customText, setCustomText] = useState<string>("")
  const [customCategory, setCustomCategory] = useState<string>("SAFETY")
  const [customDuration, setCustomDuration] = useState<number>(180)
  const [previewTab, setPreviewTab] = useState<Language>(currentLanguage)
  const [isTestingAudio, setIsTestingAudio] = useState<boolean>(false)

  const recordingRef = React.useRef<AnnouncementRecording | null>(null)
  const recordingMode = paMode === "record" && !activeBroadcast

  useEffect(() => {
    setRecordingPhase("idle")
    setRecordingError("")
    return () => {
      const recording = recordingRef.current
      if (!recording) return
      recordingRef.current = null
      recording.abort.abort()
      if (recording.recorder?.state === "recording") recording.recorder.stop()
      releaseMicrophone(recording)
    }
  }, [recordingMode])

  // Reply Modal state
  const [replyTargetRequest, setReplyTargetRequest] =
    useState<PassengerRequest | null>(null)

  // Countdown timer for active announcement
  const [timeRemainingSeconds, setTimeRemainingSeconds] = useState<number>(0)

  useEffect(() => {
    if (!activeBroadcast || activeBroadcast.active_status !== "ACTIVE") {
      setTimeRemainingSeconds(0)
      return
    }

    const updateTimer = () => {
      const now = Date.now()
      const remaining = Math.max(
        0,
        Math.floor((activeBroadcast.expires_at_ms - now) / 1000),
      )
      setTimeRemainingSeconds(remaining)
      if (remaining === 0) {
        onEndBroadcast()
      }
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)
    return () => clearInterval(interval)
  }, [activeBroadcast, onEndBroadcast])

  const sortedRequests = requests.filter((request) => request.status !== "CANCELLED").sort(newestRequestFirst)
  const seatRequests = selectedSeat ? sortedRequests.filter((request) =>
    request.seat_label === selectedSeat
    && (request.status === "PENDING" || request.status === "ACKNOWLEDGED")
  ) : []
  const searchedSeat = seatSearch.trim().toUpperCase()
  const filteredRequests = selectedSeat ? seatRequests : sortedRequests.filter(
    (request) => (!searchedSeat || request.seat_label === searchedSeat)
      && (!statusFilter || request.status === statusFilter)
  )

  const urgentCount = requests.filter(
    (r) =>
      r.priority === "URGENT" &&
      r.status !== "COMPLETED" &&
      r.status !== "CANCELLED",
  ).length

  const pendingCount = requests.filter((r) => r.status === "PENDING").length
  const acknowledgedCount = requests.filter(
    (r) => r.status === "ACKNOWLEDGED",
  ).length
  const completedCount = requests.filter((r) => r.status === "COMPLETED").length

  const formatTime = (ts: number) => {
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const formatCountdown = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60)
    const secs = totalSeconds % 60
    return `${mins}m ${secs.toString().padStart(2, "0")}s`
  }

  const handleBroadcastSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    playCabinChime()
    onStartBroadcast(selectedPaCardId, selectedDuration)
  }

  const stopVoiceRecording = () => {
    const recording = recordingRef.current
    if (!recording) return
    playSoftTap()
    if (recording.recorder?.state === "recording") {
      setRecordingPhase("transcribing")
      recording.recorder.stop()
    } else if (!recording.recorder) {
      recordingRef.current = null
      recording.abort.abort()
      setRecordingPhase("idle")
    } else {
      return
    }
    releaseMicrophone(recording)
  }

  const startVoiceRecording = async () => {
    if (recordingRef.current) return
    playSoftTap()
    setRecordingError("")
    setRecordTimerSeconds(0)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecordingError("Microphone recording is unavailable. Use HTTPS or localhost, or type the announcement.")
      return
    }

    const recording: AnnouncementRecording = { abort: new AbortController() }
    recordingRef.current = recording
    setRecordingPhase("starting")

    function finish(error = "") {
      releaseMicrophone(recording)
      if (recordingRef.current !== recording) return
      recordingRef.current = null
      setRecordingPhase("idle")
      setRecordingError(error)
    }

    try {
      recording.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (recordingRef.current !== recording) {
        releaseMicrophone(recording)
        return
      }
      const recorder = new MediaRecorder(recording.stream)
      recording.recorder = recorder
      const chunks: Blob[] = []
      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data)
      }
      recorder.onerror = () => finish("Recording failed. Try again or type the announcement.")
      recorder.onstop = async () => {
        releaseMicrophone(recording)
        if (recordingRef.current !== recording) return
        if (!chunks.length) {
          finish("No audio was recorded. Try again or type the announcement.")
          return
        }
        setRecordingPhase("transcribing")
        const audio = new Blob(chunks, { type: recorder.mimeType || chunks[0].type })
        recording.deadline = window.setTimeout(() => recording.abort.abort(), 45000)
        try {
          const { transcript } = await api.transcribeAnnouncement(audio, recording.abort.signal)
          if (recordingRef.current === recording) setCustomText(transcript)
          finish()
        } catch (error) {
          const message = recording.abort.signal.aborted
            ? "Local transcription timed out. Try again or type the announcement."
            : error instanceof TypeError
              ? "Could not reach the local server. Check the cabin Wi-Fi or type the announcement."
              : error instanceof Error ? error.message : "The recording could not be transcribed."
          finish(message)
        }
      }
      recorder.start()
      setRecordingPhase("recording")
      recording.timer = window.setInterval(() => setRecordTimerSeconds(seconds => seconds + 1), 1000)
      // Leave room for container timing and the shared model's 20-second limit.
      recording.deadline = window.setTimeout(stopVoiceRecording, 19000)
    } catch (error) {
      finish(error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name)
        ? "Microphone access was denied. Allow access or type the announcement."
        : "Could not start the microphone. Try again or type the announcement.")
    }
  }

  const handleTestAudio = (text: string, lang: Language) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return
    window.speechSynthesis.cancel()

    if (isTestingAudio) {
      setIsTestingAudio(false)
      return
    }

    const utterance = new SpeechSynthesisUtterance(text)
    const langCodeMap: Record<Language, string> = {
      en: "en-US",
      ja: "ja-JP",
      zh: "zh-TW",
      hi: "hi-IN",
      ta: "ta-IN",
      mr: "mr-IN",
    }
    utterance.lang = langCodeMap[lang] || "en-US"
    utterance.rate = 0.95
    utterance.onstart = () => setIsTestingAudio(true)
    utterance.onend = () => setIsTestingAudio(false)
    utterance.onerror = () => setIsTestingAudio(false)
    if (selectLocalSpeechVoice(utterance)) window.speechSynthesis.speak(utterance)
  }

  const handleCustomBroadcastSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const effectiveText = customText.trim()
    if (recordingRef.current || !effectiveText) return
    playCabinChime()

    const translation = generateMultilingualAnnouncement(effectiveText, customCategory)
    const payload = {
      ...translation,
      category: customCategory,
      duration_seconds: customDuration,
    }

    if (onStartCustomBroadcast) {
      onStartCustomBroadcast(payload)
    } else {
      onStartBroadcast("custom_announcement", customDuration)
    }
  }

  const currentTranslations = customText.trim() ? generateMultilingualAnnouncement(customText, customCategory) : null
  const previewText = currentTranslations?.[`text_${previewTab}`]

  const getBroadcastTitle = (b: PABroadcast) => {
    switch (currentLanguage) {
      case "ja":
        return b.title_ja || b.title_en
      case "zh":
        return b.title_zh || b.title_en
      case "hi":
        return b.title_hi || b.title_en
      case "ta":
        return b.title_ta || b.title_en
      case "mr":
        return b.title_mr || b.title_en
      default:
        return b.title_en
    }
  }

  const getBroadcastText = (b: PABroadcast) => {
    switch (currentLanguage) {
      case "ja":
        return b.text_ja || b.text_en
      case "zh":
        return b.text_zh || b.text_en
      case "hi":
        return b.text_hi || b.text_en
      case "ta":
        return b.text_ta || b.text_en
      case "mr":
        return b.text_mr || b.text_en
      default:
        return b.text_en
    }
  }

  const formatRecordSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60)
    const s = sec % 60
    return `${mins}:${s.toString().padStart(2, "0")}`
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8 space-y-6">
      {/* Public Announcement (PA) Control Box positioned directly below main header */}
      <section className="bg-surface rounded-2xl border border-line/[0.08] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-line/[0.06] pb-3 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-page border border-line/10 flex items-center justify-center text-accent">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-['Noto_Serif_JP',serif] text-sm sm:text-base font-bold text-ink">
                {t.crew.paTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!activeBroadcast && (
              <div className="inline-flex p-0.5 rounded-xl bg-page border border-line/10 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    playSoftTap()
                    setPaMode("card")
                  }}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    paMode === "card"
                      ? "bg-surface text-ink shadow-xs font-bold"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {currentLanguage === "ja" ? "承認カード" : currentLanguage === "hi" ? "कार्ड चुनें" : "Select Card"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSoftTap()
                    setPaMode("record")
                  }}
                  className={`px-3 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                    paMode === "record"
                      ? "bg-[#C8102E] text-white shadow-xs font-bold"
                      : "text-accent hover:bg-cabin-red-50"
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>{currentLanguage === "ja" ? "音声録音" : currentLanguage === "hi" ? "आवाज़ रिकॉर्ड" : "Record Announcement"}</span>
                </button>
              </div>
            )}

            {activeBroadcast && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cabin-red-50 text-cabin-red-700 text-xs font-bold border border-cabin-red-200 animate-pulse">
                <Radio className="w-3.5 h-3.5" />
                <span>BROADCASTING</span>
              </span>
            )}
          </div>
        </div>

        {activeBroadcast ? (
          <div className="p-4 rounded-xl bg-page border border-[#C8102E]/30 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-[#C8102E] text-white text-[10px] font-bold uppercase tracking-wider">
                  {activeBroadcast.category}
                </span>
                <span className="font-bold text-sm text-ink">
                  {getBroadcastTitle(activeBroadcast)}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                <Timer className="w-4 h-4 text-accent" />
                <span>{formatCountdown(timeRemainingSeconds)}</span>
              </div>
            </div>

            <p className="text-xs text-ink italic bg-surface p-3 rounded-lg border border-line/[0.06]">
              “{getBroadcastText(activeBroadcast)}”
            </p>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  playSoftTap()
                  onEndBroadcast()
                }}
                className="px-4 min-h-11 rounded-xl bg-control hover:bg-control-hover text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{t.crew.paEndAction}</span>
              </button>
            </div>
          </div>
        ) : paMode === "record" ? (
          /* Live Voice Record Broadcast Mode */
          <form onSubmit={handleCustomBroadcastSubmit} className="space-y-4">
            {/* Record / Stop Button and Live Status */}
            <div className="p-4 rounded-2xl bg-page border border-line/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (isRecording || recordingPhase === "starting") {
                      stopVoiceRecording()
                    } else {
                      startVoiceRecording()
                    }
                  }}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
                    isRecording
                      ? "bg-red-600 text-white animate-pulse ring-4 ring-red-200"
                      : "bg-[#C8102E] hover:bg-[#B00E28] text-white hover:scale-105 active:scale-95"
                  }`}
                  disabled={recordingPhase === "transcribing"}
                  aria-label={recordingPhase === "starting" ? "Cancel microphone access" : isRecording ? "Stop Recording" : "Start Recording"}
                >
                  {isRecording ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>

                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-ink">
                      {isRecording
                        ? currentLanguage === "ja"
                          ? "録音中... (マイクに向かって話してください)"
                          : currentLanguage === "hi"
                            ? "रिकॉर्डिंग जारी है... (माइक में बोलें)"
                            : "Recording Live... (Speak into microphone)"
                        : currentLanguage === "ja"
                          ? "マイクを押して録音を開始"
                          : currentLanguage === "hi"
                            ? "रिकॉर्ड करने के लिए माइक दबाएं"
                            : "Press Mic to Record Voice"}
                    </span>
                    {isRecording && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-cabin-red-100 text-cabin-red-700 text-[10px] font-mono font-bold animate-pulse">
                        {formatRecordSeconds(recordTimerSeconds)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted mt-0.5" role={recordingError ? "alert" : "status"}>
                    {recordingError || (recordingPhase === "starting" ? "Waiting for microphone access…"
                      : recordingPhase === "transcribing" ? "Transcribing on the cabin server…"
                      : currentLanguage === "ja" ? "最大19秒録音できます。送信前に文字起こしを確認してください。"
                      : currentLanguage === "hi" ? "19 सेकंड तक रिकॉर्ड करें। प्रसारण से पहले लिखित घोषणा की समीक्षा करें।"
                      : "Record up to 19 seconds. Review the transcript before broadcasting.")}
                  </p>
                </div>
              </div>

              {isRecording && (
                <div className="flex items-center gap-1 shrink-0 self-center">
                  <span className="w-1.5 h-6 bg-[#C8102E] rounded-full animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-9 bg-[#C8102E] rounded-full animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-4 bg-[#C8102E] rounded-full animate-bounce [animation-delay:300ms]" />
                  <span className="w-1.5 h-8 bg-[#C8102E] rounded-full animate-bounce [animation-delay:75ms]" />
                  <span className="w-1.5 h-5 bg-[#C8102E] rounded-full animate-bounce [animation-delay:225ms]" />
                </div>
              )}
            </div>

            {/* Editable Announcement Text Area */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-muted">
                  {currentLanguage === "ja" ? "アナウンス内容（文字起こし・直接編集可）:" : currentLanguage === "hi" ? "घोषणा विवरण (संपादित करें):" : "Announcement Text (Transcribed or Typed):"}
                </label>
                {customText && (
                  <button
                    type="button"
                    onClick={() => setCustomText("")}
                    className="text-[11px] text-muted hover:text-ink underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                value={customText}
                disabled={recordingPhase === "transcribing"}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder={
                  currentLanguage === "ja"
                    ? "ここにアナウンス内容を話すか直接入力してください（例: 気流の悪化のためシートベルトをお締めください、まもなくお食事サービスを開始します...）"
                    : currentLanguage === "hi"
                      ? "यहाँ घोषणा बोलें या लिखें (जैसे: खराब मौसम के कारण सीटबेल्ट बांधें, भोजन सेवा जल्द शुरू हो रही है...)"
                      : "Speak into microphone or type announcement text here (e.g., Please fasten seatbelts due to turbulence, meal service commencing...)"
                }
                rows={2}
                className="w-full px-3.5 py-2.5 rounded-xl border border-line/15 bg-surface text-xs sm:text-sm text-ink focus:outline-hidden focus:ring-2 focus:ring-[#C8102E]/40 resize-none shadow-2xs"
              />
            </div>

            {/* Quick Templates Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[11px] font-semibold text-subtle mr-1">
                Quick:
              </span>
              <button
                type="button"
                onClick={() => {
                  setCustomText("We are experiencing turbulence. Please return to your seat and fasten your seatbelt.")
                  setCustomCategory("SAFETY")
                }}
                className="px-2.5 py-1 rounded-lg bg-page hover:bg-cabin-stone-200 border border-line/10 text-[11px] text-ink font-medium cursor-pointer"
              >
                Turbulence
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomText("Meal and beverage service is now commencing. Please keep the aisles clear.")
                  setCustomCategory("SERVICE")
                }}
                className="px-2.5 py-1 rounded-lg bg-page hover:bg-cabin-stone-200 border border-line/10 text-[11px] text-ink font-medium cursor-pointer"
              >
                Meal Service
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomText("Our aircraft has begun its descent. Please return seats and tray tables upright.")
                  setCustomCategory("FLIGHT_STATUS")
                }}
                className="px-2.5 py-1 rounded-lg bg-page hover:bg-cabin-stone-200 border border-line/10 text-[11px] text-ink font-medium cursor-pointer"
              >
                Descent & Arrival
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomText("Lavatories are temporarily restricted for safety reasons. Please remain seated.")
                  setCustomCategory("CABIN_NOTICE")
                }}
                className="px-2.5 py-1 rounded-lg bg-page hover:bg-cabin-stone-200 border border-line/10 text-[11px] text-ink font-medium cursor-pointer"
              >
                Lavatories Notice
              </button>
            </div>

            {/* Category & Duration Selection Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Category:
                </label>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  className="w-full min-h-10 px-3 rounded-xl border border-line/15 bg-surface text-xs text-ink focus:outline-hidden focus:ring-2 focus:ring-[#C8102E]/40"
                >
                  <option value="SAFETY">SAFETY (Safety & Turbulence)</option>
                  <option value="SERVICE">SERVICE (Cabin & Meals)</option>
                  <option value="CABIN_NOTICE">CABIN_NOTICE (Lavatories & Notices)</option>
                  <option value="FLIGHT_STATUS">FLIGHT_STATUS (Descent & Schedule)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  {t.crew.paDuration}:
                </label>
                <select
                  value={customDuration}
                  onChange={(e) => setCustomDuration(Number(e.target.value))}
                  className="w-full min-h-10 px-3 rounded-xl border border-line/15 bg-surface text-xs text-ink focus:outline-hidden focus:ring-2 focus:ring-[#C8102E]/40"
                >
                  <option value={60}>1 min</option>
                  <option value={180}>3 mins (Standard)</option>
                  <option value={300}>5 mins</option>
                  <option value={600}>10 mins</option>
                </select>
              </div>
            </div>

            {/* 6-Language Translation Live Preview Accordion/Tabs */}
            <div className="p-3.5 rounded-xl bg-page border border-line/10 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                  <span>Multilingual Delivery Preview (6 Languages):</span>
                </span>

                {/* Language preview switcher */}
                <div className="flex items-center gap-1 flex-wrap">
                  {(["en", "ja", "zh", "hi", "ta", "mr"] as Language[]).map((lng) => (
                    <button
                      key={lng}
                      type="button"
                      onClick={() => setPreviewTab(lng)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase transition-all cursor-pointer max-sm:min-h-9 max-sm:min-w-8 ${
                        previewTab === lng
                          ? "bg-[#C8102E] text-white shadow-2xs"
                          : "bg-surface text-muted hover:text-ink border border-line/10"
                      }`}
                    >
                      {lng}
                    </button>
                  ))}
                </div>
              </div>

              {/* Selected Language Preview Card */}
              <div className="bg-surface p-3 rounded-lg border border-line/[0.08] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.2 rounded-md bg-cabin-stone-100 text-muted text-[9px] font-bold uppercase">
                      {previewTab.toUpperCase()}
                    </span>
                    <span className="font-bold text-xs text-ink truncate">
                      {currentTranslations?.[`title_${previewTab}`]}
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-1 italic">
                    {previewText ? `“${previewText}”` : "Record or type an announcement to preview it."}
                  </p>
                </div>

                {/* Audio TTS Test button */}
                <button
                  type="button"
                  disabled={!previewText && !isTestingAudio}
                  onClick={() => handleTestAudio(previewText || "", previewTab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    isTestingAudio
                      ? "bg-[#C8102E] text-white animate-pulse"
                      : "bg-page hover:bg-cabin-stone-200 text-ink border border-line/10"
                  }`}
                >
                  {isTestingAudio ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5" />
                      <span>Stop Test</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-accent" />
                      <span>Test Audio ({previewTab.toUpperCase()})</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Broadcast Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPaMode("card")}
                className="px-4 min-h-11 rounded-xl bg-surface hover:bg-page border border-line/15 text-ink text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={recordingBusy || !customText.trim()}
                className="min-h-11 px-5 rounded-xl bg-[#C8102E] hover:bg-[#B00E28] active:bg-[#8F0A20] text-white text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>
                  {currentLanguage === "ja"
                    ? "客室へ音声アナウンスを一斉送信"
                    : currentLanguage === "hi"
                      ? "केबिन में सार्वजनिक घोषणा भेजें"
                      : "Broadcast Announcement to Cabin"}
                </span>
              </button>
            </div>
          </form>
        ) : (
          /* Preset Card Broadcast Mode */
          <form
            onSubmit={handleBroadcastSubmit}
            className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                {t.crew.paSelectCard}
              </label>
              <select
                value={selectedPaCardId}
                onChange={(e) => {
                  const cardId = e.target.value
                  setSelectedPaCardId(cardId)
                  const card = APPROVED_PA_CARDS.find(
                    (c) => c.pa_card_id === cardId,
                  )
                  if (card) setSelectedDuration(card.default_duration_seconds)
                }}
                className="w-full min-h-11 px-3 rounded-xl border border-line/15 bg-surface text-xs text-ink focus:outline-hidden focus:ring-2 focus:ring-[#C8102E]/40"
              >
                {APPROVED_PA_CARDS.map((card) => (
                  <option key={card.pa_card_id} value={card.pa_card_id}>
                    [{card.category}] {card[`title_${currentLanguage}`] || card.title_en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                {t.crew.paDuration}
              </label>
              <select
                value={selectedDuration}
                onChange={(e) => setSelectedDuration(Number(e.target.value))}
                className="w-full min-h-11 px-3 rounded-xl border border-line/15 bg-surface text-xs text-ink focus:outline-hidden focus:ring-2 focus:ring-[#C8102E]/40"
              >
                <option value={60}>1 min</option>
                <option value={180}>3 mins (Standard)</option>
                <option value={300}>5 mins</option>
                <option value={600}>10 mins</option>
              </select>
            </div>

            <button
              type="submit"
              className="min-h-11 px-4 rounded-xl bg-[#C8102E] hover:bg-[#B00E28] text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{t.crew.paBroadcastAction}</span>
            </button>
          </form>
        )}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[22.5rem_minmax(0,1fr)]">
        <CabinMap
          requests={requests}
          language={currentLanguage}
          selectedSeat={selectedSeat}
          selectedRequests={seatRequests}
          onSelectSeat={showSeatRequests}
        />
      {/* Main Request Queue Management */}
      <section id="cabin-queue" ref={queueRef} aria-label={t.crew.queueSummary} className="min-w-0 scroll-mt-20 space-y-4">
        {/* Filters and Counters Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface p-3.5 rounded-2xl border border-line/[0.08] shadow-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-ink flex items-center gap-1.5 mr-2">
              <Filter className="w-3.5 h-3.5 text-muted" />
              <span>{t.crew.queueSummary}</span>
            </span>

            <div className="relative min-w-0 max-w-full w-48">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                ref={seatSearchRef}
                type="search"
                aria-label={t.crew.searchBySeat}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder={t.crew.searchBySeat}
                value={seatSearch}
                onChange={(event) => {
                  setSeatSearch(event.target.value)
                  setSelectedSeat(null)
                }}
                className={`h-9 w-full rounded-lg border border-line/15 bg-page pl-8 text-xs font-medium text-ink placeholder:font-normal placeholder:text-subtle focus:outline-hidden focus:ring-2 focus:ring-[#C8102E]/40 [&::-webkit-search-cancel-button]:hidden ${seatSearch ? "pr-9" : "pr-2"}`}
              />
              {seatSearch && (
                <button
                  type="button"
                  aria-label={t.crew.clearSeatSearch}
                  onClick={() => {
                    setSeatSearch("")
                    setSelectedSeat(null)
                    seatSearchRef.current?.focus()
                  }}
                  className="absolute inset-y-0 right-0 grid w-9 cursor-pointer place-items-center rounded-lg text-muted hover:text-ink"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </div>

            {([
              {
                id: "PENDING",
                label: t.crew.filterPending,
                count: pendingCount,
              },
              {
                id: "ACKNOWLEDGED",
                label: t.crew.filterAcknowledged,
                count: acknowledgedCount,
              },
              {
                id: "COMPLETED",
                label: t.crew.filterCompleted,
                count: completedCount,
              },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={statusFilter === f.id}
                onClick={() => {
                  playSoftTap()
                  setSelectedSeat(null)
                  setStatusFilter(statusFilter === f.id ? null : f.id)
                }}
                className={`px-3 min-h-9 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  statusFilter === f.id
                    ? "bg-control text-white"
                    : "bg-page text-muted hover:text-ink hover:bg-cabin-stone-200/60"
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    statusFilter === f.id
                      ? "bg-white/20 text-white"
                      : "bg-control/10 text-ink"
                  }`}
                >
                  {f.count}
                </span>
              </button>
            ))}
          </div>

          {urgentCount > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-cabin-red-50 border border-cabin-red-200 text-cabin-red-800 text-xs font-bold shrink-0">
              <AlertTriangle className="w-3.5 h-3.5 text-accent" />
              <span>
                {urgentCount} {t.crew.urgentBadge}
              </span>
            </div>
          )}
        </div>

        {selectedSeat && <p role="status" className="text-xs font-semibold text-muted">Seat {selectedSeat} · Pending and acknowledged</p>}
        {/* Request Cards List */}
        {filteredRequests.length === 0 ? (
          <div className="p-12 rounded-3xl bg-surface border border-line/[0.08] text-center shadow-xs">
            <div className="w-12 h-12 rounded-full bg-page border border-line/10 flex items-center justify-center mx-auto mb-3 text-cabin-emerald-700">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-ink">
              {selectedSeat ? "No pending requests for this seat" : searchedSeat ? t.crew.noSeatMatches : t.crew.emptyQueue}
            </h3>
            {!searchedSeat && (
              <p className="text-xs text-muted mt-1 max-w-sm mx-auto">{t.crew.emptyQueueSub}</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRequests.map((req) => {
              const reply = getLocalizedCrewReply(req, currentLanguage)
              const isUrgent = req.priority === "URGENT"
              const isPending = req.status === "PENDING"
              const isAcknowledged = req.status === "ACKNOWLEDGED"
              const isCompleted = req.status === "COMPLETED"
              const isCancelled = req.status === "CANCELLED"

              return (
                <div
                  key={req.id}
                  className={`rounded-2xl bg-surface border shadow-xs overflow-hidden transition-all duration-200 ${
                    isUrgent && !isCompleted && !isCancelled
                      ? "border-[#C8102E]/40 ring-1 ring-[#C8102E]/20"
                      : "border-line/[0.08]"
                  }`}
                >
                  <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    {/* Left: Seat, Intent, Attributes, Time */}
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* Seat Badge */}
                      <div className="flex flex-col items-center justify-center min-w-14 px-2.5 py-1.5 rounded-xl bg-page border border-line/10 text-center shrink-0">
                        <span className="text-[9px] uppercase font-bold text-subtle tracking-wider leading-none">
                          SEAT
                        </span>
                        <span className="text-base font-black text-ink tracking-tight leading-tight">
                          {req.seat_label}
                        </span>
                      </div>

                      {/* Icon */}
                      <div className="w-10 h-10 rounded-xl bg-page border border-line/[0.06] flex items-center justify-center text-ink shrink-0 mt-0.5">
                        <CategoryIcon
                          category={
                            req.category ||
                            req.intent_id as any ||
                            "water_request"
                          }
                          size={20}
                        />
                      </div>

                      {/* Details */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-ink break-words">
                            {req.title}
                          </span>

                          {/* Priority Badge */}
                          {isUrgent ? (
                            <span className="px-2 py-0.5 rounded-full bg-cabin-red-100 text-cabin-red-900 border border-cabin-red-300 text-[10px] font-bold tracking-wide">
                              {t.priorities.URGENT}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-cabin-stone-100 text-muted border border-cabin-stone-200 text-[10px] font-semibold">
                              {t.priorities.ROUTINE}
                            </span>
                          )}

                          {/* Status Badge */}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isPending
                                ? "bg-cabin-amber-50 text-cabin-amber-800 border-cabin-amber-200"
                                : isAcknowledged
                                  ? "bg-cabin-blue-50 text-cabin-blue-800 border-cabin-blue-200"
                                  : isCompleted
                                    ? "bg-cabin-emerald-50 text-cabin-emerald-800 border-cabin-emerald-200"
                                    : "bg-cabin-stone-100 text-subtle border-cabin-stone-200"
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>

                        {/* Attributes / Details */}
                        {Object.keys(req.attributes).length > 0 && (
                          <div className="flex items-center gap-2 mt-1 text-xs text-muted flex-wrap">
                            {Object.entries(req.attributes).map(([k, v]) => (
                              <span
                                key={k}
                                className="px-1.5 py-0.5 rounded-md bg-page border border-line/10 text-[11px]"
                              >
                                {k}:{" "}
                                <strong className="text-ink">{v}</strong>
                              </span>
                            ))}
                          </div>
                        )}

                        {req.notes && (
                          <p className="text-sm text-ink mt-1 whitespace-pre-wrap wrap-anywhere">
                            “{req.notes}”
                          </p>
                        )}

                        {/* Created time */}
                        <div className="flex items-center gap-3 mt-1.5 text-[10px] text-subtle">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{formatTime(req.created_at_ms)}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Crew Action Controls (Section 9.9, 9.10) */}
                    <div className="flex items-center gap-2 shrink-0 flex-wrap pt-2 md:pt-0 border-t md:border-t-0 border-line/[0.06]">
                      {/* Fixed Reply Button */}
                      {!isCompleted && !isCancelled && (
                        <button
                          type="button"
                          onClick={() => {
                            playSoftTap()
                            setReplyTargetRequest(req)
                          }}
                          className="px-3 min-h-11 rounded-xl border border-line/15 bg-surface hover:bg-cabin-stone-50 text-xs font-semibold text-ink transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5 text-muted" />
                          <span>{t.crew.actionSendReply}</span>
                        </button>
                      )}

                      {/* Acknowledge Button */}
                      {isPending && (
                        <button
                          type="button"
                          onClick={() => {
                            playSoftTap()
                            onAcknowledgeRequest(req.id)
                          }}
                          className="px-4 min-h-11 rounded-xl bg-control hover:bg-control-hover text-white text-xs font-semibold transition-colors flex items-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t.crew.actionAcknowledge}</span>
                        </button>
                      )}

                      {/* Complete Button (Only valid once ACKNOWLEDGED per Section 7.5) */}
                      {isAcknowledged && (
                        <button
                          type="button"
                          onClick={() => {
                            playCabinChime()
                            onCompleteRequest(req.id)
                          }}
                          className="px-4 min-h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t.crew.actionComplete}</span>
                        </button>
                      )}

                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cabin-emerald-50 text-cabin-emerald-800 text-xs font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t.crew.actionCompleted}</span>
                        </span>
                      )}

                      {isCancelled && (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cabin-stone-100 text-subtle text-xs font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancelled</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Reply Display Row if Reply Exists */}
                  {reply.text && (
                    <div className="px-4 py-2.5 bg-page border-t border-line/[0.06] text-xs flex items-center gap-2">
                      <span className="font-semibold text-subtle uppercase tracking-wider text-[10px]">
                        Latest Reply:
                      </span>
                      <span className="text-ink italic">
                        “
                        {reply.text}
                        ”
                      </span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      </div>

      {/* Crew Reply Modal */}
      {replyTargetRequest && (
        <CrewReplyModal
          key={replyTargetRequest.id}
          intentId={replyTargetRequest.intent_id}
          onClose={() => setReplyTargetRequest(null)}
          seatLabel={replyTargetRequest.seat_label}
          currentLanguage={currentLanguage}
          onSendReply={(replyId) => {
            onSendReplyToRequest(replyTargetRequest.id, replyId)
          }}
        />
      )}
    </div>
  )
}
