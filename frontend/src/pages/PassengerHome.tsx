import { useState } from "react"
import { Edit3, Mic } from "lucide-react"
import { RequestGrid } from "../components/RequestGrid"
import { RequestModal } from "../components/RequestModal"
import { VoiceModal } from "../components/VoiceModal"
import { TypedRequestModal } from "../components/TypedRequestModal"
import { ActiveRequests } from "../components/ActiveRequests"
import { ActivePABanner } from "../components/ActivePABanner"
import type { Language, PassengerRequest, PABroadcast, RequestCategory } from "../types"
import { playCabinChime, playSoftTap } from "../utils/audio"
import { translations } from "../utils/translations"
import { getIntentDisplay } from "../data/canonicalData"

type PassengerHomeProps = {
  currentLanguage: Language
  activeBroadcast: PABroadcast | null
  myRequests: PassengerRequest[]
  handleCancelRequest: (id: string) => void
  refreshRequests: () => void
  handleCreateRequest: (data: {
    category: RequestCategory
    subDetails: string
    notes: string
    attributes?: Record<string, string>
  }) => Promise<void>
}

export function PassengerHome({
  currentLanguage,
  activeBroadcast,
  myRequests,
  handleCancelRequest,
  handleCreateRequest,
  refreshRequests,
}: PassengerHomeProps) {
  const [activeCategoryModal, setActiveCategoryModal] =
    useState<RequestCategory | null>(null)
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false)
  const [isTypedModalOpen, setIsTypedModalOpen] = useState(false)
  const [confirmedIntent, setConfirmedIntent] = useState<RequestCategory | null>(null)

  const activeCountByCategory = myRequests
    .filter((r) => r.status === "PENDING" || r.status === "ACKNOWLEDGED")
    .reduce(
      (acc, curr) => {
        if (curr.category) {
          acc[curr.category] = (acc[curr.category] || 0) + 1
        }
        return acc
      },
      {} as Record<RequestCategory, number>,
    )

  const t = translations[currentLanguage]

  const voiceBadgeLabel =
    currentLanguage === "ja"
      ? "Voice / 音声"
      : currentLanguage === "zh"
        ? "Voice / 語音"
        : currentLanguage === "hi"
          ? "Voice / आवाज़"
          : currentLanguage === "ta"
            ? "Voice / குரல்"
            : currentLanguage === "mr"
              ? "Voice / आवाज"
              : "Voice"

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-3 py-4 sm:px-6 sm:py-6 lg:px-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-6">
      {/* Active Public Announcement Banner (Section 13.1 Screen B & Section 14) */}
      <ActivePABanner
        broadcast={activeBroadcast}
        currentLanguage={currentLanguage}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-8 lg:items-start">
        {/* Left Column: Visual Request Cards & Speak/Type Flows */}
        <div className="min-w-0 space-y-6">
          {/* Heading & Hospitality Subtitle */}
          <section className="text-left space-y-1 pt-1">
            <h1 className="font-['Noto_Serif_JP',serif] text-2xl sm:text-3xl font-bold tracking-tight text-[#202124] leading-tight">
              {t.heading}
            </h1>

            <p className="text-xs sm:text-sm text-[#5F6368] leading-relaxed max-w-xl font-normal">
              {t.supportingText}
            </p>
          </section>

          {/* The 4 Canonical Visual Service Cards */}
          <section aria-label="Passenger Request Categories">
            <RequestGrid
              currentLanguage={currentLanguage}
              onSelectCategory={(cat) => setActiveCategoryModal(cat)}
              activeCountByCategory={activeCountByCategory}
            />
          </section>

          {/* Speak / Request Flow Action */}
          <section className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                playCabinChime()
                setIsVoiceModalOpen(true)
              }}
              className="w-full relative group overflow-hidden min-h-16 py-3.5 px-4 sm:px-5 rounded-2xl bg-[#C8102E] hover:bg-[#B00E28] active:bg-[#8F0A20] text-white shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-between active:scale-[0.99] focus:outline-hidden focus:ring-2 focus:ring-[#C8102E] focus:ring-offset-2 cursor-pointer"
              aria-label={t.speakButton}
            >
              <div className="absolute right-0 top-0 bottom-0 w-28 pointer-events-none opacity-10 flex items-center justify-end pr-3">
                <Mic className="w-20 h-20" />
              </div>

              <div className="flex items-center gap-3.5 min-w-0 z-10">
                <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Mic className="w-5 h-5 text-white" />
                </div>
                <div className="text-left min-w-0">
                  <span className="font-bold text-sm sm:text-base leading-tight block truncate">
                    {t.speakButton}
                  </span>
                  <span className="text-[11px] sm:text-xs text-white/80 font-normal leading-tight block truncate mt-0.5">
                    {t.speakSubtext}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 z-10 shrink-0">
                <span className="hidden min-[380px]:inline-flex px-2.5 py-1 rounded-full bg-white/20 text-[11px] font-semibold tracking-wide">
                  {voiceBadgeLabel}
                </span>
              </div>
            </button>

            {/* Typed Request Alternative */}
            <button
              type="button"
              onClick={() => {
                playSoftTap()
                setIsTypedModalOpen(true)
              }}
              className="w-full min-h-12 py-2.5 px-4 rounded-xl bg-white hover:bg-[#FAF8F3] border border-[#202124]/[0.08] text-[#202124] text-xs font-semibold shadow-2xs hover:shadow-xs transition-all flex items-center justify-center gap-2 active:scale-[0.99] cursor-pointer"
            >
              <Edit3 className="w-4 h-4 text-[#5F6368]" />
              <span>{t.typedButton}</span>
            </button>
          </section>
        </div>

        {/* Right Column: Active Requests Section (Screen D) */}
        <div className="min-w-0">
          <ActiveRequests
            requests={myRequests}
            currentLanguage={currentLanguage}
            onCancelRequest={handleCancelRequest}
          />
        </div>
      </div>

      {/* Visual Category Modal */}
      <RequestModal
        isOpen={Boolean(activeCategoryModal)}
        onClose={() => setActiveCategoryModal(null)}
        category={activeCategoryModal}
        currentLanguage={currentLanguage}
        onSubmit={(data) => {
          handleCreateRequest(data)
        }}
      />

      {/* Voice Review & Confirmation Modal (Screen C) */}
      <VoiceModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        currentLanguage={currentLanguage}
        onSwitchToTyped={() => setIsTypedModalOpen(true)}
        onConfirmed={(receipt) => {
          setConfirmedIntent(receipt.intent_id as RequestCategory)
          refreshRequests()
        }}
      />

      {/* Typed Request Alternative Modal */}
      <TypedRequestModal
        isOpen={isTypedModalOpen}
        onClose={() => setIsTypedModalOpen(false)}
        currentLanguage={currentLanguage}
        onSubmit={(data) => {
          handleCreateRequest(data)
        }}
      />
      <div className="sr-only" role="status">
        {confirmedIntent ? "Sent to crew · " + getIntentDisplay(confirmedIntent, currentLanguage).label : ""}
      </div>
    </main>
  )
}
