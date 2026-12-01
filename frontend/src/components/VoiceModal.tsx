import React, { useState, useEffect, useRef } from "react"
import { RequestCategory, Language, VoicePreviewOutcome } from "../types"
import { translations } from "../utils/translations"
import {
  ALL_CANONICAL_INTENTS,
  CANONICAL_VISUAL_CATEGORIES,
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

interface VoiceModalProps {
  isOpen: boolean
  onClose: () => void
  currentLanguage: Language
  onSwitchToTyped?: () => void
  onSubmit: (data: {
    category: RequestCategory
    subDetails: string
    notes: string
    attributes: Record<string, string>
  }) => void
}

const KEYWORD_MAP: Record<RequestCategory, string[]> = {
  // Urgent (4)
  safety_concern: [
    "safety", "hazard", "fire", "smoke", "burning", "flame", "engine", "spark", "danger", "seatbelt sign", "fuel", "gas leak",
    "आग", "धुआं", "धुआँ", "खतरा", "जलने की बदबू", "इंजन", "आपातकाल", "आपातकालीन", "सुरक्षा", "सीटबेल्ट", "खतरनाक", "आग लगी",
    "aag", "dhuan", "khatra", "jalne", "emergency", "fire", "smoke",
    "火", "火災", "煙", "焦げ臭い", "煙が出ている", "火事", "エンジン", "危険", "安全",
    "火災", "冒煙", "著火", "發動機", "危險", "安全",
    "தீ", "புகை", "ஆபத்து", "எரிதல்",
    "आग", "धूर", "धोका", "इंजिन", "सुरक्षा",
  ],
  medical_help: [
    "doctor", "medic", "medical", "nurse", "chest pain", "heart", "breath", "breathing", "bleeding", "blood", "faint", "unconscious", "emergency", "injured", "wound",
    "डॉक्टर", "दवा", "चिकित्सा", "सीने में दर्द", "सांस", "खून", "बेहोश", "दर्द", "चोट", "इमरजेंसी", "बीमार", "अस्पताल",
    "doctor", "dard", "khoon", "saans", "behoshi", "tabiyat", "bimar",
    "医者", "医師", "体調不良", "胸が痛い", "息が苦しい", "呼吸困難", "出血", "血", "怪我", "倒れた", "意識不明", "急病",
    "醫生", "醫師", "胸痛", "呼吸困難", "流血", "受傷", "暈倒", "急救",
    "மருத்துவர்", "நெஞ்சு வலி", "மூச்சுத்திணறல்", "இரத்தம்", "மருத்துவம்",
    "डॉक्टर", "छातीत दुखणे", "श्वास", "रक्त", "जखमी", "तातडीची मदत",
  ],
  motion_sickness: [
    "motion sickness", "vomit", "vomiting", "throw up", "nauseous", "nausea", "dizzy", "airsick", "sickness bag", "barf",
    "उल्टी", "चक्कर", "जी मिचलाना", "मतली", "मोशन सिकनेस", "उल्टी का बैग",
    "ulti", "chakkar", "ji ghabrana",
    "吐き気", "乗り物酔い", "気分が悪い", "エチケット袋", "酔い止め", "嘔吐",
    "暈機", "想吐", "嘔吐", "頭暈", "清潔袋",
    "குமட்டல்", "வாந்தி", "மயக்கம்",
    "मळमळ", "उलटी", "चक्कर",
  ],
  accessibility_assist: [
    "assist", "accessibility", "wheelchair", "mobility", "walk", "stand", "transfer", "aisle chair",
    "मदद", "सहायता", "सुलभता", "व्हीलचेयर", "चलने में परेशानी", "उठना", "खड़े होना", "चलना",
    "madad", "sahayata", "chalne",
    "お手伝い", "サポート", "車いす", "移動", "立ち上がれない", "歩行",
    "行動不便", "協助", "輪椅", "扶持",
    "மாற்றுத்திறனாளி", "உதவி", "சக்கர நாற்காலி",
    "सुलभता", "मदत", "चालण्यास मदत", "व्हीलचेअर",
  ],

  // Routine (11)
  lavatory_assist: [
    "washroom", "toilet", "bathroom", "restroom", "lavatory", "loo", "pee", "occupied", "where is the washroom", "where is the bathroom", "where is the toilet", "restroom location",
    "शौचालय", "वॉशरूम", "बाथरूम", "टॉयलेट", "शौचालय कहाँ है", "बाथरूम जाना है", "टॉयलेट किधर है", "वॉशरूम जाना है", "शौचालय किधर है", "वॉशरूम कहाँ है",
    "washroom", "bathroom", "toilet", "shauchalay", "shauchalaya", "loo",
    "お手洗い", "トイレ", "化粧室", "洗面所", "トイレはどこ",
    "洗手間", "廁所", "化妝室", "便所", "洗手間在哪",
    "கழிவறை", "கழிப்பறை", "டாய்லெட்",
    "शौचालय", "टॉयलेट", "बाथरूम कुठे आहे",
  ],
  water_request: [
    "water", "drink", "h2o", "thirst", "thirsty", "glass of water", "mineral water", "cold water", "warm water",
    "पानी", "जल", "वाटर", "पीने का पानी", "ठंडा पानी", "गरम पानी", "गुनगुना पानी", "प्यास", "प्यासा", "पानी चाहिए", "पानी ला दो",
    "paani", "pani", "pyas",
    "お水", "水", "白湯", "冷水", "飲用水", "水ください", "のどが渇いた", "飲み物",
    "喝水", "水", "礦泉水", "口渴", "溫水", "冰水",
    "தண்ணீர்", "நீர்", "குடிநீர்", "வெந்நீர்", "தாகம்",
    "पाणी", "जल", "पिण्याचे पाणी", "कोमट पाणी", "तहान",
  ],
  blanket_request: [
    "blanket", "cold", "chilly", "freezing", "warmth", "cover", "quilt",
    "कंबल", "ब्लैंकेट", "ठंड", "कंबल चाहिए", "ठंड लग रही है", "चादर", "ओढ़ने", "सर्दी",
    "kambal", "thand", "thandi",
    "毛布", "ブランケット", "寒い", "冷気", "冷える", "掛け物",
    "毛毯", "冷", "毯子", "太冷了", "保暖",
    "போர்வை", "பிளாங்கெட்", "குளிர்", "போர்வை வேண்டும்",
    "ब्लँकेट", "घोंगडी", "थंडी", "ब्लँकेट हवे", "चादर",
  ],
  pillow_request: [
    "pillow", "cushion", "sleep", "rest", "tired", "headrest", "nap",
    "तकिया", "पिलो", "सिरहाने", "तकिया चाहिए", "सोना है", "नींद आ रही है", "कुशन",
    "takiya", "neend", "sona",
    "枕", "まくら", "眠い", "横になりたい", "クッション", "睡眠",
    "枕頭", "靠枕", "睡覺", "想睡", "抱枕",
    "தலையணை", "பில்லோ", "தலையணை வேண்டும்", "தூக்கம்",
    "उशी", "पिलो", "उशी हवी", "झोप",
  ],
  bag_help: [
    "bag", "baggage", "luggage", "overhead", "bin", "locker", "suitcase", "carry-on", "heavy bag",
    "सामान", "बैग", "लगेज", "सूटकेस", "ऊपर रखना", "सामान उठाने में मदद", "भारी बैग",
    "saman", "bag", "luggage",
    "荷物", "手荷物", "手荷物棚", "スーツケース", "上の棚", "重い荷物",
    "行李", "隨身行李", "行李艙", "行李架", "皮箱",
    "கைப்பை", "பயணப்பை", "சூட்கேஸ்",
    "सामान", "बॅग", "लगेज", "सामान ठेवणे",
  ],
  headphone_request: [
    "headphone", "headphones", "earphone", "earphones", "headset", "audio", "jack", "entertainment",
    "हेडफ़ोन", "ईयरफ़ोन", "हेडसेट", "ईयरबड", "आवाज़ नहीं आ रही",
    "headphone", "earphone",
    "ヘッドホン", "イヤホン", "音声", "イヤフォン",
    "耳機", "耳麥", "耳塞",
    "ஹெட்போன்", "இயர்போன்",
    "हेडफोन", "इयरफोन",
  ],
  meal_inquiry: [
    "meal", "food", "dinner", "lunch", "breakfast", "eat", "hungry", "snack", "menu", "vegetarian", "dietary",
    "खाना", "भोजन", "नाश्ता", "भूख", "भूख लगी है", "खाना कब मिलेगा", "शाकाहारी",
    "khana", "bhookh", "bhojan",
    "機内食", "お食事", "ご飯", "お腹空いた", "メニュー", "配膳",
    "餐點", "飛機餐", "用餐", "肚子餓", "菜單", "素食",
    "உணவு", "சாப்பாடு", "பசி", "காலை உணவு",
    "जेवण", "खाद्यपदार्थ", "भूक", "नाश्ता",
  ],
  tea_coffee: [
    "tea", "coffee", "hot drink", "green tea", "black tea", "espresso", "latte", "decaf",
    "चाय", "कॉफ़ी", "गर्म चाय", "कॉफी", "ग्रीन टी", "चाय चाहिए", "गरम पानी",
    "chai", "coffee", "chaha",
    "お茶", "緑茶", "紅茶", "コーヒー", "温かいお茶", "ホットコーヒー",
    "茶", "綠茶", "紅茶", "咖啡", "熱茶",
    "தேநீர்", "காபி", "டீ",
    "चहा", "कॉफी", "ग्रीन टी",
  ],
  seat_issue: [
    "seat", "recline", "tray table", "armrest", "reading light", "broken", "stuck", "screen",
    "सीट", "ट्रे टेबल", "सीट पीछे नहीं हो रही", "टेबल टूटी है", "लाइट खराब है", "स्क्रीन",
    "seat", "table", "recline",
    "座席", "シート", "リクライニング", "テーブル", "読書灯", "壊れている", "動かない",
    "座椅", "椅背", "餐桌", "閱讀燈", "故障", "卡住",
    "இருக்கை", "மேஜை", "விளக்கு பழுது",
    "सीट", "टेबल", "खराब", "लाईट",
  ],
  customs_form: [
    "customs", "immigration", "declaration", "landing card", "arrival card", "form", "pen", "write",
    "सीमा शुल्क", "आव्रजन", "कस्टम फॉर्म", "इमिग्रेशन कार्ड", "फॉर्म", "पेन", "लिखने के लिए पेन",
    "customs", "form", "pen", "immigration",
    "税関申告書", "入国カード", "申告書", "ペン", "ボールペン",
    "海關申報單", "入境卡", "申報表", "原子筆", "筆",
    "சுங்கப் படிவம்", "குடியேற்ற அட்டை", "பேனா",
    "इमिग्रेशन फॉर्म", "कस्टम्स", "पेन",
  ],
  baby_care: [
    "baby", "infant", "diaper", "bassinet", "formula", "milk", "bottle", "child",
    "बच्चा", "शिशु", "डायपर", "बच्चे का दूध", "गर्म पानी बोतल", "पालना",
    "baby", "bachha", "diaper",
    "赤ちゃん", "乳幼児", "ミルク", "オムツ", "ベビーベッド", "調乳",
    "嬰兒", "幼兒", "尿布", "奶粉", "熱水沖奶",
    "குழந்தை", "பால்", "டயப்பர்",
    "बाळ", "लहान मूल", "डायपर", "दूध",
  ],
}

export const VoiceModal: React.FC<VoiceModalProps> = ({
  isOpen,
  onClose,
  currentLanguage,
  onSwitchToTyped,
  onSubmit,
}) => {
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
  const latestTranscriptRef = useRef("")
  const recognitionRef = useRef<any>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)

  const SpeechRecognitionCtor =
    typeof window !== "undefined"
      ? (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition
      : undefined

  // Reset state when modal opens
  useEffect(() => {
    if (!isOpen) {
      setTranscript("")
      setPreviewId(null)
      setSuggestedCategory(null)
      setConfidenceScore(0)
      setAlternativeIntents([])
      setIsListening(false)
      setIsProcessing(false)
      setIsSubmitting(false)
      setErrorText("")
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
        streamRef.current = null
      }
      return
    }

    setTranscript("")
    setPreviewId(null)
    setSuggestedCategory(null)
    setConfidenceScore(0)
    setAlternativeIntents([])
    setErrorText("")
  }, [isOpen])

  // Setup Web Speech recognition for real-time live preview while recording
  useEffect(() => {
    if (!isOpen || !SpeechRecognitionCtor) return
    const recognition = new SpeechRecognitionCtor()
    recognition.continuous = false
    recognition.interimResults = true

    const langMap: Record<Language, string> = {
      ja: "ja-JP",
      zh: "zh-TW",
      hi: "hi-IN",
      ta: "ta-IN",
      mr: "mr-IN",
      en: "en-US",
    }
    recognition.lang = langMap[currentLanguage] || "en-US"

    recognition.onresult = (event: any) => {
      const text = event.results[event.resultIndex][0].transcript
      latestTranscriptRef.current = text
      setTranscript(text)
      classifySpokenText(text)
    }
    recognition.onerror = () => {
      // Non-fatal, MediaRecorder will still process audio via Whisper
    }
    recognitionRef.current = recognition

    return () => {
      try {
        recognition.abort()
      } catch {}
      recognitionRef.current = null
    }
  }, [isOpen, currentLanguage, SpeechRecognitionCtor])

  if (!isOpen) return null

  const t = translations[currentLanguage]

  const classifySpokenText = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) {
      setSuggestedCategory(null)
      setConfidenceScore(0)
      setAlternativeIntents([])
      return
    }

    const lower = trimmed.toLowerCase()
    let matched: RequestCategory | null = null
    let maxMatches = 0

    for (const cat of ALL_CANONICAL_INTENTS) {
      const keywords = KEYWORD_MAP[cat] || []
      const count = keywords.filter((k) =>
        lower.includes(k.toLowerCase()),
      ).length
      if (count > maxMatches) {
        maxMatches = count
        matched = cat
      }
    }

    if (matched && maxMatches > 0) {
      setSuggestedCategory(matched)

      if (
        lower.includes("warm") ||
        lower.includes("白湯") ||
        lower.includes("温") ||
        lower.includes("溫") ||
        lower.includes("गुनगुना") ||
        lower.includes("गरम") ||
        lower.includes("வெதுவெதுப்பான") ||
        lower.includes("कोमट")
      ) {
        setTemperature("WARM")
      } else if (
        lower.includes("room") ||
        lower.includes("常温") ||
        lower.includes("常溫") ||
        lower.includes("सामान्य") ||
        lower.includes("सादा") ||
        lower.includes("சாதாரண")
      ) {
        setTemperature("ROOM_TEMP")
      } else {
        setTemperature("COLD")
      }

      if (maxMatches > 1) {
        setConfidenceScore(0.94)
        setOutcome("SUGGESTED")
      } else {
        setConfidenceScore(0.78)
        setOutcome("REQUIRES_CHOICE")
      }

      // Up to two candidate alternative intents (Section 13.1 Screen C)
      const alts = ALL_CANONICAL_INTENTS.filter((c) => c !== matched).slice(
        0,
        2,
      )
      setAlternativeIntents(alts)
    } else {
      // No match found: NEVER arbitrarily default to water_request
      setSuggestedCategory(null)
      setConfidenceScore(0.35)
      setOutcome("UNRELIABLE")
      setAlternativeIntents([...ALL_CANONICAL_INTENTS.slice(0, 4)])
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop()
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {}
    }
    setIsListening(false)
  }

  const startRecording = async () => {
    setTranscript("")
    latestTranscriptRef.current = ""
    setPreviewId(null)
    setErrorText("")
    audioChunksRef.current = []

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setErrorText(
        "Microphone input requires HTTPS or localhost on mobile browsers. Please use the request cards or typed request option."
      )
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      const mimeCandidates = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/wav",
      ]
      const supportedMime = mimeCandidates.find((m) =>
        typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)
      )

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream)

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data)
        }
      }

      recorder.onstop = async () => {
        setIsListening(false)
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop())
          streamRef.current = null
        }

        if (audioChunksRef.current.length === 0) return

        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        })

        // Send to local Whisper + SetFit pipeline on backend
        setIsProcessing(true)
        try {
          const preview = await api.uploadVoiceRequest(
            audioBlob,
            recorder.mimeType?.includes("mp4") ? "voice.mp4" : "voice.webm"
          )

          setPreviewId(preview.preview_id)
          if (preview.transcript) {
            setTranscript(preview.transcript)
            latestTranscriptRef.current = preview.transcript
            classifySpokenText(preview.transcript)
          }

          if (preview.intent_id) {
            setSuggestedCategory(preview.intent_id as RequestCategory)
          }
          if (preview.confidence) {
            setConfidenceScore(preview.confidence)
          }
          if (preview.outcome) {
            setOutcome(preview.outcome)
          }
          if (preview.attributes?.temperature) {
            setTemperature(preview.attributes.temperature as any)
          }
          if (preview.alternatives && preview.alternatives.length > 0) {
            setAlternativeIntents(
              preview.alternatives
                .map((a) => a.intent_id as RequestCategory)
                .filter(Boolean)
            )
          }
        } catch (err: any) {
          console.warn("Backend voice processing warning, fallback to client classification:", err)
          const fallbackText = latestTranscriptRef.current || transcript
          if (fallbackText) {
            setTranscript(fallbackText)
            classifySpokenText(fallbackText)
          }
        } finally {
          setIsProcessing(false)
        }
      }

      recorder.start(250)
      mediaRecorderRef.current = recorder
      setIsListening(true)

      // Also start Web Speech if available for instant interim visual feedback
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start()
        } catch {}
      }

      // Automatically stop after 15 seconds per Section 12.3
      setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
          stopRecording()
        }
      }, 15000)
    } catch (err: any) {
      console.warn("Microphone access error:", err)
      setErrorText("Microphone access denied or unavailable. You can type or use request cards.")
      setIsListening(false)
    }
  }

  const toggleListening = () => {
    playSoftTap()
    if (isListening) {
      stopRecording()
    } else {
      startRecording()
    }
  }

  const handleSelectAlternative = (alt: RequestCategory) => {
    playSoftTap()
    setSuggestedCategory(alt)
    setConfidenceScore(0.85)
    setOutcome("SUGGESTED")
    const newAlts = ALL_CANONICAL_INTENTS.filter((c) => c !== alt).slice(
      0,
      2,
    )
    setAlternativeIntents(newAlts)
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

  const handleConfirmSend = () => {
    if (isSubmitting || !suggestedCategory || !transcript.trim()) return
    setIsSubmitting(true)
    playCabinChime()

    const display = getIntentDisplay(suggestedCategory, currentLanguage)
    const attributes: Record<string, string> = {}
    if (suggestedCategory === "water_request") {
      attributes["temperature"] = temperature
    }

    onSubmit({
      category: suggestedCategory,
      subDetails: `${display.label}${
        suggestedCategory === "water_request" ? ` (${temperature})` : ""
      }`,
      notes: transcript.trim(),
      attributes,
    })
    setIsSubmitting(false)
    onClose()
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
      <div className="absolute inset-0" onClick={onClose} />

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
                disabled={isProcessing}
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

          {!SpeechRecognitionCtor && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              {t.voice.unsupported}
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
                latestTranscriptRef.current = e.target.value
                classifySpokenText(e.target.value)
              }}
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

                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-[#80868B] block uppercase tracking-wider">
                      {t.voice.confidence}
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-700">
                      {Math.round(confidenceScore * 100)}%
                    </span>
                  </div>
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
          {alternativeIntents.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5F6368] block">
                {t.voice.alternatives}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {alternativeIntents.map((alt) => (
                  <button
                    key={alt}
                    type="button"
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
                isSubmitting || !suggestedCategory || !transcript.trim()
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
