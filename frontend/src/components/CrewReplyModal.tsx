import React, { useState } from "react"
import type { Language } from "../types"
import { translations } from "../utils/translations"
import { getCrewReplyGroups } from "../data/canonicalData"
import { MessageSquare, X, Send, Check } from "lucide-react"
import { playSoftTap, playCabinChime } from "../utils/audio"

interface CrewReplyModalProps {
  intentId: string
  onClose: () => void
  seatLabel: string
  currentLanguage: Language
  onSendReply: (replyId: string) => void
}

export const CrewReplyModal: React.FC<CrewReplyModalProps> = ({
  intentId,
  onClose,
  seatLabel,
  currentLanguage,
  onSendReply,
}) => {
  const t = translations[currentLanguage]
  const { specific, common } = getCrewReplyGroups(intentId, currentLanguage)
  const groups = [
    { title: t.replyModal.specificReplies, replies: specific },
    { title: t.replyModal.commonReplies, replies: common },
  ].filter((group) => group.replies.length > 0)
  const [selectedReplyId, setSelectedReplyId] = useState(specific[0]?.id ?? common[0]?.id)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedReplyId) return
    playCabinChime()
    onSendReply(selectedReplyId)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#202124]/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />

      <div role="dialog" aria-modal="true" aria-labelledby="crew-reply-title" className="relative w-full sm:max-w-lg bg-surface rounded-t-3xl sm:rounded-2xl shadow-2xl border border-line/10 overflow-hidden z-10 animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
        <div className="px-5 py-4 border-b border-line/[0.08] flex items-center justify-between bg-page">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-control text-white flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 id="crew-reply-title" className="font-bold text-ink text-base leading-tight">
                {t.replyModal.title}
              </h3>
              <p className="text-xs text-muted font-medium">
                Seat {seatLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={t.actions.close}
            onClick={() => {
              playSoftTap()
              onClose()
            }}
            className="w-11 h-11 -mr-2 inline-flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-hover/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
          <div className="min-h-0 space-y-4 overflow-y-auto p-5">
            {groups.map((group) => (
              <fieldset key={group.title} className="min-w-0 space-y-2.5">
                <legend className="mb-2 text-xs font-semibold text-muted">{group.title}</legend>
                {group.replies.map((reply) => {
                  const isSelected = selectedReplyId === reply.id
                  return (
                    <label
                      key={reply.id}
                      className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-all has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                        isSelected ? "border-line bg-page ring-1 ring-line" : "border-line/10 bg-surface hover:border-line/20"
                      }`}
                    >
                      <input
                        type="radio"
                        name="crew-reply"
                        value={reply.id}
                        checked={isSelected}
                        onChange={() => {
                          playSoftTap()
                          setSelectedReplyId(reply.id)
                        }}
                        className="sr-only"
                      />
                      <span className="min-w-0">
                        <span className={`block text-xs font-bold ${isSelected ? "text-ink" : "text-muted"}`}>{reply.label}</span>
                        <span className="mt-1 block text-xs italic leading-relaxed text-ink">“{reply.message}”</span>
                      </span>
                      <span aria-hidden="true" className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border ${
                        isSelected ? "border-line bg-control" : "border-[#80868B]"
                      }`}>
                        {isSelected && <Check className="size-3 text-white" />}
                      </span>
                    </label>
                  )
                })}
              </fieldset>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-3 px-5 pb-5 pt-2">
            <button
              type="button"
              onClick={() => {
                playSoftTap()
                onClose()
              }}
              className="w-1/3 min-h-11 rounded-xl border border-line/15 font-semibold text-xs text-ink hover:bg-cabin-stone-50 transition-colors"
            >
              {t.replyModal.cancelButton}
            </button>
            <button
              type="submit"
              disabled={!selectedReplyId}
              className="w-2/3 min-h-11 rounded-xl bg-control hover:bg-control-hover text-white font-semibold text-xs tracking-wide shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.replyModal.sendButton}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
