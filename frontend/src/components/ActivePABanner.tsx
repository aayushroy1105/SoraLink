import React, { useState, useEffect, useRef } from "react"
import { PABroadcast, Language } from "../types"
import { Megaphone, Radio, Clock, Volume2, VolumeX, Sparkles } from "lucide-react"
import { selectLocalSpeechVoice, playCabinChime } from "../utils/audio"

interface ActivePABannerProps {
  broadcast: PABroadcast | null
  currentLanguage: Language
}

export const ActivePABanner: React.FC<ActivePABannerProps> = ({
  broadcast,
  currentLanguage,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(0)
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false)
  const lastSpokenIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!broadcast || broadcast.active_status !== "ACTIVE") {
      setSecondsLeft(0)
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }
      setIsSpeaking(false)
      return
    }

    const calc = () => {
      const remaining = Math.max(
        0,
        Math.floor((broadcast.expires_at_ms - Date.now()) / 1000),
      )
      setSecondsLeft(remaining)
    }

    calc()
    const timer = setInterval(calc, 1000)
    return () => clearInterval(timer)
  }, [broadcast])

  const getTitle = (lang: Language = currentLanguage) => {
    if (!broadcast) return ""
    switch (lang) {
      case "ja":
        return broadcast.title_ja || broadcast.title_en
      case "zh":
        return broadcast.title_zh || broadcast.title_en
      case "hi":
        return broadcast.title_hi || broadcast.title_en
      case "ta":
        return broadcast.title_ta || broadcast.title_en
      case "mr":
        return broadcast.title_mr || broadcast.title_en
      default:
        return broadcast.title_en
    }
  }

  const getMessage = (lang: Language = currentLanguage) => {
    if (!broadcast) return ""
    switch (lang) {
      case "ja":
        return broadcast.text_ja || broadcast.text_en
      case "zh":
        return broadcast.text_zh || broadcast.text_en
      case "hi":
        return broadcast.text_hi || broadcast.text_en
      case "ta":
        return broadcast.text_ta || broadcast.text_en
      case "mr":
        return broadcast.text_mr || broadcast.text_en
      default:
        return broadcast.text_en
    }
  }

  const speakAnnouncement = (overrideLang?: Language) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !broadcast) return

    window.speechSynthesis.cancel()

    const lang = overrideLang || currentLanguage
    const textToSpeak = `${getTitle(lang)}. ${getMessage(lang)}`

    const utterance = new SpeechSynthesisUtterance(textToSpeak)
    const langCodeMap: Record<Language, string> = {
      en: "en-US",
      ja: "ja-JP",
      zh: "zh-TW",
      hi: "hi-IN",
      ta: "ta-IN",
      mr: "mr-IN",
    }
    utterance.lang = langCodeMap[lang] || "en-US"
    utterance.rate = 0.92

    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => setIsSpeaking(false)

    if (selectLocalSpeechVoice(utterance)) window.speechSynthesis.speak(utterance)
  }

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }
    setIsSpeaking(false)
  }

  // Automatic chime and speech readout when new broadcast arrives
  useEffect(() => {
    if (
      broadcast &&
      broadcast.active_status === "ACTIVE" &&
      broadcast.broadcast_id !== lastSpokenIdRef.current
    ) {
      lastSpokenIdRef.current = broadcast.broadcast_id
      playCabinChime()
      // Small timeout to let chime sound before speaking
      const t = setTimeout(() => {
        speakAnnouncement(currentLanguage)
      }, 700)
      return () => clearTimeout(t)
    }
  }, [broadcast?.broadcast_id])

  // Re-read or adjust speech if language is changed while active
  useEffect(() => {
    if (broadcast && isSpeaking) {
      speakAnnouncement(currentLanguage)
    }
  }, [currentLanguage])

  if (!broadcast || broadcast.active_status !== "ACTIVE" || secondsLeft <= 0) {
    return null
  }

  const formatCountdown = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60)
    const secs = totalSeconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const title = getTitle(currentLanguage)
  const message = getMessage(currentLanguage)

  const bannerBadgeLabel =
    currentLanguage === "ja"
      ? "機内一斉アナウンス"
      : currentLanguage === "zh"
        ? "客艙全體廣播"
        : currentLanguage === "hi"
          ? "केबिन सार्वजनिक घोषणा"
          : currentLanguage === "ta"
            ? "கேபின் பொது அறிவிப்பு"
            : currentLanguage === "mr"
              ? "केबिन सार्वजनिक घोषणा"
              : "CABIN PUBLIC ANNOUNCEMENT"

  const listenButtonLabel =
    currentLanguage === "ja"
      ? "音声を聞く"
      : currentLanguage === "zh"
        ? "語音朗讀"
        : currentLanguage === "hi"
          ? "घोषणा सुनें"
          : currentLanguage === "ta"
            ? "அறிவிப்பைக் கேளுங்கள்"
            : currentLanguage === "mr"
              ? "घोषणा ऐका"
              : "Listen Announcement"

  const stopButtonLabel =
    currentLanguage === "ja"
      ? "停止"
      : currentLanguage === "zh"
        ? "停止"
        : currentLanguage === "hi"
          ? "रोकें"
          : currentLanguage === "ta"
            ? "நிறுத்து"
            : currentLanguage === "mr"
              ? "थांबवा"
              : "Stop Audio"

  return (
    <div
      role="region"
      aria-label="Active Cabin Announcement"
      className="w-full rounded-2xl bg-[#C8102E] text-white p-4 sm:p-5 shadow-lg border border-[#8F0A20] animate-in fade-in slide-in-from-top-3 duration-300 relative overflow-hidden ring-2 ring-[#C8102E]/30"
    >
      {/* Decorative background watermark */}
      <div className="absolute right-0 top-0 bottom-0 w-36 pointer-events-none opacity-10 flex items-center justify-end pr-4 text-white">
        <Megaphone className="w-28 h-28" />
      </div>

      <div className="relative z-10 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] sm:text-xs font-bold tracking-wider uppercase backdrop-blur-xs">
              <Radio className="w-3.5 h-3.5 text-white animate-pulse" />
              <span>{bannerBadgeLabel}</span>
            </span>

            <span className="px-2.5 py-0.5 rounded-full bg-black/25 text-[10px] sm:text-xs font-semibold text-white/95">
              {broadcast.category}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Audio Listen / Read-Aloud Button */}
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) {
                  stopSpeaking()
                } else {
                  speakAnnouncement(currentLanguage)
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all shadow-sm cursor-pointer ${
                isSpeaking
                  ? "bg-white text-[#C8102E] animate-pulse ring-2 ring-white/60"
                  : "bg-white/20 hover:bg-white/30 text-white border border-white/20"
              }`}
              title={isSpeaking ? stopButtonLabel : listenButtonLabel}
            >
              {isSpeaking ? (
                <>
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                  <span>{stopButtonLabel}</span>
                  <span className="flex gap-0.5 items-center ml-1">
                    <span className="w-1 h-2.5 bg-[#C8102E] animate-bounce [animation-delay:0ms]" />
                    <span className="w-1 h-3.5 bg-[#C8102E] animate-bounce [animation-delay:150ms]" />
                    <span className="w-1 h-2 bg-[#C8102E] animate-bounce [animation-delay:300ms]" />
                  </span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{listenButtonLabel}</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-1.5 text-xs font-semibold bg-black/25 px-2.5 py-1 rounded-full text-white/95">
              <Clock className="w-3.5 h-3.5" />
              <span>{formatCountdown(secondsLeft)}</span>
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-['Noto_Serif_JP',serif] text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
            <span>{title}</span>
            {currentLanguage !== "en" && (
              <span className="text-[10px] font-sans font-normal px-2 py-0.5 rounded-full bg-white/15 text-white/90">
                {currentLanguage.toUpperCase()}
              </span>
            )}
          </h3>

          <p className="text-xs sm:text-sm text-white/95 mt-1.5 leading-relaxed font-normal bg-black/10 p-2.5 rounded-xl border border-white/10">
            {message}
          </p>

          {currentLanguage !== "en" && broadcast.text_en && broadcast.text_en !== message && (
            <p className="text-[11px] text-white/75 mt-1 italic pl-1">
              EN: {broadcast.text_en}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
