import React, { useState, useRef, useEffect } from "react"
import { CraneLogo } from "./CraneLogo"
import { Language, AppScreen } from "../types"
import { translations } from "../utils/translations"
import {
  Moon,
  Sun,
  Volume2,
  VolumeX,
  Globe,
  ChevronDown,
  Check,
  ShieldCheck,
  LogOut,
} from "lucide-react"
import { isSoundEnabled, toggleSound, playSoftTap } from "../utils/audio"

interface HeaderProps {
  currentLanguage: Language
  onLanguageChange: (lang: Language) => void
  seatLabel: string
  currentScreen: AppScreen
  onLogoutCrew?: () => void
  onLogoutPassenger?: () => void
}

const LANGUAGES: { code: Language; label: string; sub: string }[] = [
  { code: "en", label: "English", sub: "EN" },
  { code: "ja", label: "日本語", sub: "JA" },
  { code: "zh", label: "繁體中文", sub: "ZH" },
  { code: "hi", label: "हिन्दी", sub: "HI" },
  { code: "ta", label: "தமிழ்", sub: "TA" },
  { code: "mr", label: "मराठी", sub: "MR" },
]

export const Header: React.FC<HeaderProps> = ({
  currentLanguage,
  onLanguageChange,
  seatLabel,
  currentScreen,
  onLogoutCrew,
  onLogoutPassenger,
}) => {
  const t = translations[currentLanguage]
  const [langDropdownOpen, setLangDropdownOpen] = useState(false)
  const [dark, setDark] = useState(document.documentElement.dataset.theme === "dark")
  const toggleTheme = () => {
    const theme = dark ? "light" : "dark"
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem("soralink_theme", theme)
    } catch {
      // The current page can still change theme when storage is unavailable.
    }
    setDark(!dark)
  }
  const [soundOn, setSoundOn] = useState(true)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setSoundOn(isSoundEnabled())
  }, [])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setLangDropdownOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const handleSoundToggle = () => {
    const next = toggleSound()
    setSoundOn(next)
    if (next) playSoftTap()
  }

  const isCrewScreen =
    currentScreen === "crew-dashboard" || currentScreen === "crew-login"

  return (
    <header className="sticky top-0 z-30 w-full bg-page/95 backdrop-blur-md border-b border-line/[0.08] transition-colors">
      <div className="max-w-6xl mx-auto px-2.5 sm:px-6 lg:px-8 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] flex items-center justify-between gap-1.5 sm:gap-3 min-w-0">
        {/* Brand Logo & Wordmark (responsive scaling to prevent 320px overlap) */}
        <div className="flex items-center gap-2 min-w-0 shrink">
          <div className="flex items-center text-left">
            <CraneLogo
              size="sm"
              showWordmark={true}
              className="scale-95 min-[360px]:scale-100 origin-left"
            />
          </div>

          {/* Keep enough room for the adjacent controls on narrow screens. */}
          {!isCrewScreen && seatLabel && (
            <div className="hidden min-[400px]:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface border border-line/10 text-xs font-semibold text-ink shadow-2xs">
              <span className="text-[10px] text-subtle uppercase">Seat</span>
              <span>{seatLabel}</span>
            </div>
          )}

          {/* Crew badge indicator on crew screens */}
          {isCrewScreen && (
            <span className="hidden min-[400px]:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-control text-white text-[10px] font-bold tracking-wider">
              <ShieldCheck className="w-3 h-3 text-accent" />
              <span>CREW</span>
            </span>
          )}
        </div>

        {/* Right Action Controls: Sound, Language, Crew Logout */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Sound Cabin Chime Mute/Unmute */}
          <button
            type="button"
            onClick={handleSoundToggle}
            className="w-11 h-11 inline-flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-hover/60 transition-colors cursor-pointer"
            title={soundOn ? "Mute cabin chimes" : "Enable cabin chimes"}
            aria-label={soundOn ? "Mute cabin sound" : "Enable cabin sound"}
          >
            {soundOn ? (
              <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 text-ink" />
            ) : (
              <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-subtle" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="size-11 shrink-0 inline-flex items-center justify-center rounded-full text-ink hover:bg-hover/60 transition-colors cursor-pointer"
            aria-label="Dark mode"
            aria-pressed={dark}
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <Moon className="size-4 sm:size-5" /> : <Sun className="size-4 sm:size-5" />}
          </button>

          {/* Language Selector Dropdown (EN / JA / ZH / HI / TA / MR) */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setLangDropdownOpen(!langDropdownOpen)}
              className="flex items-center gap-1 px-2.5 min-h-11 rounded-full bg-surface border border-line/10 text-xs font-semibold text-ink hover:border-[#C8102E]/40 transition-all shadow-2xs focus:outline-hidden focus:ring-1 focus:ring-[#C8102E]/40 active:scale-95 cursor-pointer"
              aria-haspopup="true"
              aria-expanded={langDropdownOpen}
              aria-label="Select Language"
            >
              <Globe className="w-3.5 h-3.5 text-accent" />
              <span className="uppercase text-[11px] tracking-wide font-bold">
                {currentLanguage.toUpperCase()}
              </span>
              <ChevronDown className="w-3 h-3 text-muted" />
            </button>

            {langDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-44 bg-surface rounded-2xl shadow-xl border border-line/10 py-1.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-150 max-h-[80vh] overflow-y-auto">
                <div className="px-3 py-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase border-b border-line/5 mb-1">
                  Language / 言語 / भाषा / மொழி
                </div>
                {LANGUAGES.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      onLanguageChange(item.code)
                      setLangDropdownOpen(false)
                      playSoftTap()
                    }}
                    className={`w-full flex items-center justify-between px-3 min-h-11 text-left transition-colors cursor-pointer ${currentLanguage === item.code
                        ? "bg-accent-soft text-accent font-semibold"
                        : "text-ink hover:bg-page"
                      }`}
                  >
                    <span className="text-xs font-medium">{item.label}</span>
                    <div className="flex items-center gap-1.5">
                      {currentLanguage === item.code ? (
                        <Check className="w-3.5 h-3.5 text-accent" />
                      ) : (
                        <span className="text-[10px] text-subtle font-mono">
                          {item.sub}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Crew Logout action when on crew screens */}
          {isCrewScreen &&
            currentScreen === "crew-dashboard" &&
            onLogoutCrew && (
              <button
                type="button"
                onClick={() => {
                  playSoftTap()
                  onLogoutCrew()
                }}
                className="flex items-center gap-1.5 px-3 min-h-11 rounded-full bg-control text-white hover:bg-control-hover text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                title={t.actions.logout}
                aria-label={t.actions.logout}
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden text-xs font-semibold sm:inline">
                  {t.actions.logout}
                </span>
              </button>
            )}

          {/* Passenger Logout action when on passenger screen */}
          {!isCrewScreen &&
            currentScreen === "passenger-home" &&
            onLogoutPassenger && (
              <button
                type="button"
                onClick={() => {
                  playSoftTap()
                  onLogoutPassenger()
                }}
                className="flex items-center gap-1.5 px-3 min-h-11 rounded-full bg-cabin-stone-100 hover:bg-cabin-stone-200 border border-line/10 text-ink text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                title={t.actions.logout}
                aria-label={t.actions.logout}
              >
                <LogOut className="w-3.5 h-3.5 shrink-0 text-muted" />
                <span className="text-xs font-semibold hidden sm:inline">
                  {t.actions.logout}
                </span>
              </button>
            )}
        </div>
      </div>
    </header>
  )
}
