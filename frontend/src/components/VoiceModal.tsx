import { useEffect, useRef, useState } from "react"
import { Mic, Square } from "lucide-react"
import type { Language, RequestCategory } from "../types"
import { getIntentDisplay } from "../data/canonicalData"
import { api } from "../services/api"
import { playCabinChime, playSoftTap } from "../utils/audio"
import { translations } from "../utils/translations"

type Preview = Awaited<ReturnType<typeof api.uploadVoiceRequest>>
type Receipt = Awaited<ReturnType<typeof api.confirmVoiceRequest>>

interface VoiceModalProps {
  isOpen: boolean
  onClose: () => void
  currentLanguage: Language
  onSwitchToTyped: () => void
  onConfirmed: (receipt: Receipt) => void
}

const mimeTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/wav"]

export function VoiceModal({ isOpen, onClose, currentLanguage, onSwitchToTyped, onConfirmed }: VoiceModalProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const generation = useRef(0)
  const submitting = useRef(false)
  const [transcript, setTranscript] = useState("")
  const [preview, setPreview] = useState<Preview | null>(null)
  const [editOrigin, setEditOrigin] = useState<string | null>(null)
  const [selection, setSelection] = useState<{ intent: string; token: string } | null>(null)
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState("")
  const [retry, setRetry] = useState(false)
  const t = translations[currentLanguage]

  useEffect(() => {
    const element = dialog.current
    if (!isOpen || !element) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element.showModal()
    return () => {
      generation.current += 1
      clearTimeout(timer.current)
      if (recorder.current?.state === "recording") recorder.current.stop()
      stream.current?.getTracks().forEach(track => track.stop())
      stream.current = null
      recorder.current = null
      element.close()
      opener?.focus()
      setPreview(null)
      setEditOrigin(null)
      setSelection(null)
      setTranscript("")
      setListening(false)
      setBusy(false)
      setError("")
      setRetry(false)
    }
  }, [isOpen])

  function stopRecording() {
    clearTimeout(timer.current)
    if (recorder.current?.state === "recording") recorder.current.stop()
  }

  async function toggleRecording() {
    playSoftTap()
    if (listening) {
      stopRecording()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(t.voice.errorCapture)
      return
    }
    const run = ++generation.current
    setError("")
    setRetry(false)
    setPreview(null)
    setEditOrigin(null)
    setSelection(null)
    setTranscript("")
    setBusy(true)
    try {
      if (preview) {
        await api.invalidateVoiceRequest(preview.preview_id).catch((err: Error & { code?: string }) => {
          if (!["PREVIEW_EXPIRED", "PREVIEW_NOT_FOUND", "PREVIEW_REJECTED", "PREVIEW_CONSUMED"].includes(err.code ?? "")) {
            throw err
          }
        })
      }
      const media = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (run !== generation.current) {
        media.getTracks().forEach(track => track.stop())
        return
      }
      stream.current = media
      const supported = mimeTypes.find(mime => MediaRecorder.isTypeSupported(mime))
      const capture = new MediaRecorder(media, supported ? { mimeType: supported } : undefined)
      const chunks: Blob[] = []
      capture.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data)
      }
      capture.onstop = async () => {
        media.getTracks().forEach(track => track.stop())
        if (run !== generation.current) return
        stream.current = null
        recorder.current = null
        setListening(false)
        setBusy(true)
        try {
          if (!chunks.length) throw new Error(t.voice.errorCapture)
          const mime = capture.mimeType || "audio/webm"
          const filename = mime.includes("mp4") ? "voice.mp4" : mime.includes("wav") ? "voice.wav" : "voice.webm"
          const result = await api.uploadVoiceRequest(new Blob(chunks, { type: mime }), filename)
          if (run !== generation.current) return
          setTranscript(result.transcript)
          setPreview(result)
        } catch (err) {
          if (run === generation.current) setError(err instanceof Error ? err.message : t.voice.errorCapture)
        } finally {
          if (run === generation.current) setBusy(false)
        }
      }
      capture.start(250)
      recorder.current = capture
      setListening(true)
      setBusy(false)
      timer.current = setTimeout(stopRecording, 15000)
    } catch (err) {
      if (run === generation.current) {
        stream.current?.getTracks().forEach(track => track.stop())
        stream.current = null
        setError(err instanceof Error ? err.message : t.voice.errorCapture)
        setBusy(false)
      }
    }
  }

  function editTranscript(value: string) {
    setTranscript(value)
    setSelection(null)
    setError("")
    setRetry(false)
    if (!preview) return
    const run = ++generation.current
    setPreview(null)
    setEditOrigin(preview.preview_id)
    void api.invalidateVoiceRequest(preview.preview_id).catch(err => {
      if (run === generation.current) setError(err instanceof Error ? err.message : "Could not invalidate the preview.")
    })
  }

  async function reviewEditedTranscript() {
    if (!editOrigin || !transcript.trim()) return
    const run = ++generation.current
    setError("")
    setBusy(true)
    try {
      const updated = await api.reclassifyVoiceRequest(editOrigin, transcript)
      if (run !== generation.current) return
      setPreview(updated)
      setEditOrigin(null)
      setTranscript(updated.transcript)
    } catch (err) {
      if (run === generation.current) setError(err instanceof Error ? err.message : "Could not review the transcript.")
    } finally {
      if (run === generation.current) setBusy(false)
    }
  }

  async function select(intent: string, action: "choose" | "accept_suggestion") {
    if (!preview || busy || submitting.current) return
    const run = generation.current
    setSelection(null)
    setError("")
    setRetry(false)
    setBusy(true)
    try {
      const result = await api.selectVoiceChoice(preview.preview_id, intent, transcript, action)
      if (run === generation.current) setSelection({ intent, token: result.selection_id })
    } catch (err) {
      if (run === generation.current) setError(err instanceof Error ? err.message : "Selection failed.")
    } finally {
      if (run === generation.current) setBusy(false)
    }
  }

  async function send() {
    if (!preview || !selection || busy || submitting.current) return
    submitting.current = true
    setSending(true)
    setError("")
    try {
      const receipt = await api.confirmVoiceRequest(preview.preview_id, selection.intent, transcript, selection.token)
      playCabinChime()
      onConfirmed(receipt)
      onClose()
    } catch (err) {
      const serverError = err as Error & { status?: number }
      if (serverError.status && serverError.status < 500) {
        setPreview(null)
        setSelection(null)
        setRetry(false)
        setError(serverError.message)
      } else {
        setRetry(true)
        setError("The receipt did not arrive. Retry the same voice confirmation.")
      }
    } finally {
      submitting.current = false
      setSending(false)
    }
  }

  function manual() {
    if (submitting.current) return
    if (preview) void api.rejectVoiceRequest(preview.preview_id).catch(() => {})
    onClose()
    onSwitchToTyped()
  }

  function label(intent: string) {
    return getIntentDisplay(intent as RequestCategory, currentLanguage).label
  }

  const suggestion = preview?.outcome === "SUGGESTED" ? preview.intent_id : null
  const candidates = preview?.outcome !== "UNRELIABLE" ? preview?.alternatives ?? [] : []
  const disabled = busy || sending || listening
  const status = listening ? t.voice.listening
    : sending ? t.voice.submitting
    : busy ? "Processing voice request…"
    : selection ? "Selected " + label(selection.intent) + "."
    : editOrigin ? "Review the edited transcript before choosing an intent."
    : preview?.outcome === "UNRELIABLE" ? t.voice.outcomeUnreliable
    : preview?.outcome === "REQUIRES_CHOICE" ? t.voice.outcomeRequiresChoice
    : ""

  return (
    <dialog ref={dialog} aria-labelledby="voice-title" aria-modal="true"
      onCancel={event => { event.preventDefault(); if (!submitting.current) onClose() }}
      className="m-auto max-h-[90dvh] w-[min(92vw,32rem)] rounded-2xl border border-[#202124]/15 bg-white p-5 text-[#202124] shadow-xl backdrop:bg-[#202124]/60">
      <div className="space-y-4">
        <header className="flex items-center justify-between gap-3">
          <h2 id="voice-title" className="text-lg font-bold">{t.voice.title}</h2>
          <button type="button" autoFocus disabled={sending} onClick={onClose} className="min-h-11 px-2">
            {t.actions.close}
          </button>
        </header>
        <button type="button" disabled={busy || sending} onClick={toggleRecording}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#202124]/20 px-3 py-2">
          {listening ? <Square size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
          {listening ? "Stop listening" : t.voice.tapToSpeak}
        </button>
        <div>
          <label htmlFor="voice-transcript" className="mb-1 block font-semibold">{t.voice.transcriptLabel}</label>
          <textarea id="voice-transcript" value={transcript} disabled={disabled || (!preview && !editOrigin)}
            dir="auto" maxLength={2000} rows={2} onChange={event => editTranscript(event.target.value)}
            className="w-full rounded-md border border-stone-600 p-2" />
        </div>
        {editOrigin && (
          <button type="button" disabled={disabled || !transcript.trim()} onClick={reviewEditedTranscript}
            className="min-h-11 rounded-xl border border-[#202124]/20 px-3 py-2">
            Review edited transcript
          </button>
        )}
        <div role="status" aria-atomic="true">{status}</div>
        {error && <p role="alert" className="rounded bg-red-50 p-2 text-red-900">{error}</p>}
        {suggestion && (
          <section aria-label={t.voice.suggestedIntent} className="rounded-xl border border-[#202124]/15 bg-[#FAF8F3] p-3">
            <p>{t.voice.suggestedIntent} <strong>{label(suggestion)}</strong></p>
            <p className="text-sm text-stone-700">{getIntentDisplay(suggestion as RequestCategory, currentLanguage).description}</p>
            <button type="button" disabled={disabled} className="min-h-11 underline"
              onClick={() => select(suggestion, "accept_suggestion")}>
              Use this suggestion · {label(suggestion)}
            </button>
          </section>
        )}
        {candidates.length > 0 && (
          <fieldset disabled={disabled} className="space-y-1">
            <legend className="font-semibold">{t.voice.alternatives}</legend>
            {candidates.map(entry => (
              <label key={entry.intent_id} className="flex min-h-10 items-center gap-2">
                <input type="radio" name="voice-intent" value={entry.intent_id}
                  checked={selection?.intent === entry.intent_id}
                  onChange={() => select(entry.intent_id, "choose")} />
                {label(entry.intent_id)}
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={disabled} onClick={manual}
            className="min-h-11 rounded-xl border border-[#202124]/20 px-3 py-2">Use manual request</button>
          <button type="button" disabled={!preview || !selection || disabled} onClick={send}
            className="min-h-11 rounded-xl bg-[#A50B24] px-3 py-2 font-semibold text-white disabled:bg-stone-500">
            {selection ? (retry ? "Retry · " : "") + t.actions.sendRequest + " · " + label(selection.intent) : t.actions.sendRequest}
          </button>
        </div>
      </div>
    </dialog>
  )
}
