import React, { useState } from "react"
import { Language } from "../types"
import { translations } from "../utils/translations"
import { CraneLogo } from "../components/CraneLogo"
import { ShieldCheck, ArrowRight, AlertCircle, Loader2 } from "lucide-react"
import { playSoftTap, playCabinChime } from "../utils/audio"
import { api } from "../services/api"

interface CrewLoginProps {
  currentLanguage: Language
  onLoginSuccess: () => void
}

export const CrewLogin: React.FC<CrewLoginProps> = ({
  currentLanguage,
  onLoginSuccess,
}) => {
  const t = translations[currentLanguage]
  const [pinInput, setPinInput] = useState("")
  const [pinError, setPinError] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    playSoftTap()

    const trimmed = pinInput.trim()
    if (!trimmed || trimmed.length < 4) {
      setPinError(t.crew.pinError)
      return
    }

    setPinError("")
    setIsLoading(true)

    try {
      await api.loginCrew(trimmed)
      playCabinChime()
      onLoginSuccess()
    } catch (error) {
      setPinError(error instanceof TypeError
        ? "Could not reach the cabin server. Check the local Wi-Fi and try again."
        : error instanceof Error ? error.message : "Login failed. Try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md mx-auto px-4 py-8 sm:py-12 flex flex-col justify-center min-h-[calc(100dvh-5rem)]">
      <div className="bg-surface rounded-3xl border border-line/[0.08] shadow-lg p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-1">
            <CraneLogo size="md" showWordmark={true} />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-control text-white text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
            <span>CREW ACCESS</span>
          </div>
          <h1 className="font-['Noto_Serif_JP',serif] text-xl sm:text-2xl font-bold text-ink tracking-tight">
            {t.crew.loginTitle}
          </h1>
          <p className="text-xs sm:text-sm text-muted font-normal leading-relaxed">
            {t.crew.loginSubtitle}
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              {t.crew.pinLabel}
            </label>
            <div className="relative">
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value)
                  if (pinError) setPinError("")
                }}
                placeholder={t.crew.pinPlaceholder}
                disabled={isLoading}
                maxLength={64}
                className="w-full px-4 min-h-12 rounded-xl border border-line/15 bg-page/50 text-base font-bold text-ink placeholder:font-normal placeholder:text-subtle focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-[#C8102E]/40 tracking-widest text-center"
              />
            </div>
            {pinError && (
              <p className="mt-1.5 text-xs text-accent flex items-center gap-1 font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{pinError}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-12 rounded-xl bg-control hover:bg-control-hover active:bg-neutral-900 text-white font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying credentials...</span>
              </>
            ) : (
              <>
                <span>{t.crew.loginButton}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
