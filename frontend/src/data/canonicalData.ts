// SoraLink Canonical Datasets conforming strictly to Master Implementation Plan v1.1
// Contracts: docs/INTENT_CATALOG.md, docs/API_CONTRACT.md, Part 7, Part 13, Part 14

import { PACard, PassengerRequest, IntentMetadata, RequestCategory, Language, Priority } from "../types"
import crewResponses from "../../../data/catalog/crew_responses.json"

// Approved Public Announcement cards (Master Implementation Plan Section 14.1)
export const APPROVED_PA_CARDS: PACard[] = [
  {
    pa_card_id: "fasten_seatbelt",
    category: "SAFETY",
    title_en: "Fasten Seatbelt & Turbulence",
    title_ja: "シートベルト着用サイン（乱気流）",
    title_zh: "繫緊安全帶（氣流顛簸）",
    title_hi: "सीटबेल्ट बांधें और अशांत हवा (टर्बुलेंस)",
    title_ta: "இருக்கைப்பட்டை அணியவும் (காற்று சீரற்ற நிலை)",
    title_mr: "सीटबेल्ट बांधा आणि टर्ब्युलन्स",
    text_en:
      "Please return to your seat and fasten your seatbelt securely due to turbulence.",
    text_ja:
      "ただいま気流の悪いところを通過しております。お席にお戻りになりシートベルトをお締めください。",
    text_zh: "飛機正在通過氣流顛簸區域，請即刻回座並繫緊安全帶。",
    text_hi:
      "खराब मौसम और टर्बुलेंस के कारण कृपया अपनी सीट पर लौटें और सीटबेल्ट सुरक्षित रूप से बांधें।",
    text_ta:
      "காற்று சீரற்ற நிலை காரணமாகத் தயவுசெய்து உங்கள் இருக்கைக்குத் திரும்பி இருக்கைப்பட்டையை அணியவும்.",
    text_mr: "टर्ब्युलन्समुळे कृपया आपल्या जागेवर परत जा आणि सीटबेल्ट सुरक्षितपणे बांधा.",
    default_duration_seconds: 180,
  },
  {
    pa_card_id: "service_starting",
    category: "SERVICE",
    title_en: "Cabin Service Commencing",
    title_ja: "機内サービス開始",
    title_zh: "機內客艙服務開始",
    title_hi: "केबिन सेवा प्रारंभ",
    title_ta: "கேபின் சேவை தொடங்குகிறது",
    title_mr: "केबिन सेवा सुरू होत आहे",
    text_en:
      "In-flight service is commencing shortly. Our crew will be moving through the cabin with beverages and amenities.",
    text_ja:
      "まもなく機内サービスを開始いたします。乗務員がお飲み物や備品をお持ちして通路を通行いたします。",
    text_zh: "客艙服務即將開始，空服員將於走道提供飲品與備品服務。",
    text_hi:
      "उड़ान में केबिन सेवा जल्द शुरू हो रही है। हमारे क्रू सदस्य पेय और सुविधाओं के साथ केबिन से गुजरेंगे।",
    text_ta:
      "விமான சேவை விரைவில் தொடங்குகிறது. எங்கள் குழுவினர் பானங்கள் மற்றும் வசதிகளுடன் வருவார்கள்.",
    text_mr:
      "विमानातील सेवा लवकरच सुरू होत आहे. आमचे कर्मचारी पेये आणि सुविधा घेऊन केबिनमधून येतील.",
    default_duration_seconds: 300,
  },
  {
    pa_card_id: "initial_descent",
    category: "FLIGHT_STATUS",
    title_en: "Initial Descent Preparation",
    title_ja: "降下準備のご案内",
    title_zh: "開始下降準備",
    title_hi: "उतरने की प्रारंभिक तैयारी",
    title_ta: "விமானம் இறங்குவதற்கான ஆரம்ப ஏற்பாடுகள்",
    title_mr: "खाली उतरण्याची प्राथमिक तयारी",
    text_en:
      "Our aircraft has begun its initial descent. Please ensure your seatbelt is fastened and personal items are stowed.",
    text_ja:
      "当機は着陸に向け降下を開始いたしました。シートベルトをお確かめのうえ、手荷物はお足元にお収めください。",
    text_zh: "本班機已開始下降，請確認安全帶已繫妥，並將隨身行李妥善放置。",
    text_hi:
      "हमारे विमान ने उतरना शुरू कर दिया है। कृपया सुनिश्चित करें कि आपकी सीटबेल्ट बंधी है और सामान सुरक्षित रखा है।",
    text_ta:
      "நமது விமானம் தரையிறங்கத் தொடங்கியுள்ளது. உங்கள் இருக்கைப்பட்டை கட்டப்பட்டுள்ளதா என உறுதிப்படுத்தவும்.",
    text_mr:
      "आपले विमान खाली उतरू लागले आहे. कृपया आपला सीटबेल्ट बांधलेला असल्याची आणि सामान ठेवल्याची खात्री करा.",
    default_duration_seconds: 600,
  },
  {
    pa_card_id: "lavatory_limited",
    category: "CABIN_NOTICE",
    title_en: "Lavatories Temporarily Restricted",
    title_ja: "お手洗い使用の一時制限",
    title_zh: "洗手間暫停使用通知",
    title_hi: "शौचालय का उपयोग अस्थायी रूप से प्रतिबंधित",
    title_ta: "கழிவறை பயன்பாடு தற்காலிகமாக நிறுத்தப்பட்டுள்ளது",
    title_mr: "शौचालयाचा वापर तात्पुरता मर्यादित",
    text_en:
      "Lavatories are temporarily restricted while the fasten seatbelt sign is illuminated. We apologize for the inconvenience.",
    text_ja:
      "シートベルト着用サイン点灯のため、お手洗いの使用を一時制限させていただいております。",
    text_zh: "繫緊安全帶指示燈亮起期間，洗手間暫停使用，敬請見諒。",
    text_hi:
      "सीटबेल्ट संकेत चालू रहने तक शौचालयों का उपयोग अस्थायी रूप से प्रतिबंधित है। असुविधा के लिए हमें खेद है।",
    text_ta:
      "இருக்கைப்பட்டை விளக்கு எரியும்போது கழிப்பறை பயன்பாடு தற்காலிகமாக நிறுத்தப்பட்டுள்ளது. சிரமத்திற்கு வருந்துகிறோம்.",
    text_mr:
      "सीटबेल्ट दिवा सुरू असेपर्यंत शौचालयाचा वापर तात्पुरता मर्यादित आहे. गैरसोयीबद्दल आम्ही दिलगीर आहोत.",
    default_duration_seconds: 180,
  },
  {
    pa_card_id: "turbulence",
    category: "SAFETY",
    title_en: "Turbulence Reminder",
    title_ja: "乱気流に関するご案内",
    title_zh: "氣流顛簸提醒",
    title_hi: "टर्बुलेंस अनुस्मारक",
    title_ta: "காற்று சீரற்ற நிலை நினைவூட்டல்",
    title_mr: "टर्ब्युलन्स सूचना",
    text_en: "We are expecting turbulence. Please return to your seat and fasten your seat belt.",
    text_ja: "揺れが予想されます。お席にお戻りになり、シートベルトをお締めください。",
    text_zh: "預期前方將有氣流顛簸，請儘速回座並繫緊安全帶。",
    text_hi: "खराब मौसम और टर्बुलेंस की संभावना है। कृपया अपनी सीट पर लौटें और सीटबेल्ट बांधें।",
    text_ta: "காற்று சீரற்ற நிலை எதிர்பார்க்கப்படுகிறது. தயவுசெய்து உங்கள் இருக்கைக்குத் திரும்பி இருக்கைப்பட்டையை அணியவும்.",
    text_mr: "टर्ब्युलन्सची शक्यता आहे. कृपया आपल्या जागेवर परत जा आणि सीटबेल्ट बांधा.",
    default_duration_seconds: 180,
  },
  {
    pa_card_id: "meal_service",
    category: "SERVICE",
    title_en: "Meal & Beverage Service",
    title_ja: "お食事とお飲み物のご案内",
    title_zh: "客艙餐飲服務",
    title_hi: "भोजन और पेय सेवा",
    title_ta: "உணவு மற்றும் பான சேவை",
    title_mr: "भोजन आणि पेये सेवा",
    text_en: "Meal and beverage service is in progress. Please use SoraLink to submit a service request.",
    text_ja: "機内食およびお飲み物のご提供中です。ご要望はSoraLinkよりお申し付けください。",
    text_zh: "餐飲服務進行中，歡迎使用 SoraLink 提出需求。",
    text_hi: "भोजन और पेय सेवा जारी है। कृपया सेवा अनुरोध भेजने के लिए SoraLink का उपयोग करें।",
    text_ta: "உணவு மற்றும் பான சேவை நடைபெறுகிறது. சேவை கோரிக்கையை சமர்ப்பிக்க SoraLink-ஐப் பயன்படுத்தவும்.",
    text_mr: "जेवण आणि पेय सेवा सुरू आहे. सेवेची विनंती करण्यासाठी कृपया SoraLink वापरा.",
    default_duration_seconds: 180,
  },
  {
    pa_card_id: "arrival_preparation",
    category: "FLIGHT_STATUS",
    title_en: "Arrival Preparation",
    title_ja: "着陸態勢への移行",
    title_zh: "即將抵達準備",
    title_hi: "आगमन की तैयारी",
    title_ta: "தரையிறங்குவதற்கான ஏற்பாடுகள்",
    title_mr: "उतरण्याची पूर्वतयारी",
    text_en: "We will be preparing for arrival shortly. Please follow crew instructions and ensure your seat belt is fastened when requested.",
    text_ja: "まもなく着陸に向けた準備に入ります。乗務員の指示に従い、シートベルトをお締めください。",
    text_zh: "即將進入著陸準備階段，請遵循機組指示並繫好安全帶。",
    text_hi: "हम जल्द ही उतरने की तैयारी करेंगे। कृपया क्रू के निर्देशों का पालन करें और सीटबेल्ट बांधें।",
    text_ta: "நாங்கள் விரைவில் தரையிறங்கத் தயாராகிறோம். பணிப்பாளர் வழிகாட்டுதலைப் பின்பற்றி இருக்கைப்பட்டையை அணியவும்.",
    text_mr: "आम्ही लवकरच उतरण्याची तयारी करू. कृपया कर्मचाऱ्यांच्या सूचनांचे पालन करा आणि सीटबेल्ट बांधा.",
    default_duration_seconds: 180,
  },
  {
    pa_card_id: "boarding_update",
    category: "CABIN_NOTICE",
    title_en: "Boarding Update",
    title_ja: "ご搭乗案内",
    title_zh: "登機更新",
    title_hi: "बोर्डिंग अपडेट",
    title_ta: "விமானத்தில் ஏறும் தகவல்",
    title_mr: "बोर्डिंग माहिती",
    text_en: "Boarding is in progress. Please follow the crew's instructions and keep the aisle clear.",
    text_ja: "現在ご搭乗手続き中です。乗務員の案内に従い、通路を空けてお進みください。",
    text_zh: "登機手續進行中，請遵循機組人員指引並保持走道暢通。",
    text_hi: "बोर्डिंग प्रक्रिया जारी है। कृपया क्रू सदस्यों के निर्देशों का पालन करें और रास्ता साफ रखें।",
    text_ta: "பயணிகள் ஏறுவது நடைபெறுகிறது. பணிப்பாளர் அறிவுறுத்தல்களைப் பின்பற்றி பாதையை சீராக வைக்கவும்.",
    text_mr: "बोर्डिंग सुरू आहे. कृपया कर्मचाऱ्यांच्या सूचनांचे पालन करा आणि मार्ग मोकळा ठेवा.",
    default_duration_seconds: 120,
  },
  {
    pa_card_id: "cabin_crew_assistance",
    category: "SERVICE",
    title_en: "Crew In-Cabin Assistance",
    title_ja: "乗務員対応中案内",
    title_zh: "空服員巡視中",
    title_hi: "क्रू सहायता जारी",
    title_ta: "பணிப்பாளர் உதவி அறிவிப்பு",
    title_mr: "कर्मचारी मदत सूचना",
    text_en: "A crew member is assisting another passenger. Thank you for your patience.",
    text_ja: "現在乗務員が他のお客様に対応中です。恐れ入りますが今しばらくお待ちください。",
    text_zh: "空服員正在協助其他旅客，感謝您的耐心體諒。",
    text_hi: "एक क्रू सदस्य दूसरे यात्री की सहायता कर रहे हैं। आपके धैर्य के लिए धन्यवाद।",
    text_ta: "ஒரு பணிப்பாளர் மற்றொரு பயணிக்கு உதவுகிறார். உங்கள் பொறுமைக்கு நன்றி.",
    text_mr: "एक कर्मचारी दुसऱ्या प्रवाशास मदत करत आहेत. आपल्या संयमाबद्दल धन्यवाद.",
    default_duration_seconds: 120,
  },
]

type CatalogReply = {
  applies_to?: string
  label: string
  labels?: Partial<Record<Language, string>>
  messages: Partial<Record<Language, string>> & { en: string }
}

const replyCatalog: Record<string, CatalogReply> = crewResponses.responses

export function getLocalizedCrewReply(
  request: Pick<PassengerRequest, "crew_reply_id" | "crew_reply_text_en" | "crew_reply_text_ja">,
  language: Language,
) {
  const messages = request.crew_reply_id ? replyCatalog[request.crew_reply_id]?.messages : undefined
  const localized = messages?.[language] ?? (language === "ja" ? request.crew_reply_text_ja : undefined)
  return localized
    ? { text: localized, language }
    : { text: messages?.en ?? request.crew_reply_text_en, language: "en" as const }
}

export function getCrewReplyGroups(intentId: string, language: Language) {
  const replies = Object.entries(replyCatalog)
    .filter(([, entry]) => entry.applies_to && (entry.applies_to === "all" || entry.applies_to === intentId))
    .map(([id, entry]) => ({
      id,
      scope: entry.applies_to,
      label: entry.labels?.[language] ?? entry.label,
      message: entry.messages[language] ?? entry.messages.en,
    }))
  return {
    specific: replies.filter((reply) => reply.scope !== "all"),
    common: replies.filter((reply) => reply.scope === "all"),
  }
}

// The 4 Canonical Visual Request Cards allowed on Passenger Homepage (Section 13.1 Screen B)
export const CANONICAL_VISUAL_CATEGORIES: RequestCategory[] = [
  "water_request",
  "blanket_request",
  "pillow_request",
  "accessibility_assist",
]

// All 15 Canonical Intents supported across Voice, Typed Request, and Backend AI Classifier
export const ALL_CANONICAL_INTENTS: RequestCategory[] = [
  "medical_help",
  "accessibility_assist",
  "safety_concern",
  "motion_sickness",
  "water_request",
  "blanket_request",
  "pillow_request",
  "bag_help",
  "headphone_request",
  "meal_inquiry",
  "tea_coffee",
  "lavatory_assist",
  "seat_issue",
  "customs_form",
  "baby_care",
]

export function getIntentDisplay(intentId: string, lang: Language = "en") {
  const meta = INTENT_CATALOG[intentId]
  if (!meta) {
    const fallbackTitle = intentId.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    return {
      label: fallbackTitle,
      subLabel: fallbackTitle,
      description: fallbackTitle,
      shortBadge: "General",
      priority: "ROUTINE" as Priority,
    }
  }

  const labelKey = `label_${lang}` as keyof IntentMetadata
  const descKey = `description_${lang}` as keyof IntentMetadata
  const label = (meta[labelKey] as string) || meta.label_en || intentId
  const subLabel = meta.label_ja || meta.label_en || intentId
  const description = (meta[descKey] as string) || meta.description_en || ""

  return {
    label,
    subLabel,
    description,
    shortBadge: meta.priority === "URGENT" ? "Urgent Priority" : "In-Flight Care",
    priority: meta.priority,
  }
}

// Intent catalog metadata for all 15 canonical intents (Section 7.1)
export const INTENT_CATALOG: Record<string, IntentMetadata> = {
  // Urgent (4)
  medical_help: {
    intent_id: "medical_help",
    priority: "URGENT",
    label_en: "Medical Assistance",
    label_ja: "医療救護・体調不良",
    label_zh: "醫療與身體不適協助",
    label_hi: "चिकित्सा सहायता",
    label_ta: "மருத்துவ உதவி",
    label_mr: "वैद्यकीय साहाय्य",
    description_en: "Passenger requests urgent medical care or attention.",
    description_ja: "救急対応または体調不良のサポートを要請します。",
    description_zh: "請求緊急醫療照護或協助。",
    description_hi: "यात्री तत्काल चिकित्सा देखभाल या ध्यान देने का अनुरोध करते हैं।",
    description_ta: "பயணி அவசர மருத்துவ சிகிச்சை அல்லது கவனிப்பைக் கோருகிறார்.",
    description_mr: "प्रवासी तातडीच्या वैद्यकीय मदतीची विनंती करतात.",
  },
  accessibility_assist: {
    intent_id: "accessibility_assist",
    priority: "URGENT",
    label_en: "Accessibility Assistance",
    label_ja: "お手伝い・移動サポート",
    label_zh: "行動與無障礙協助",
    label_hi: "सुलभता सहायता",
    label_ta: "மாற்றுத்திறனாளி உதவி",
    label_mr: "सुलभता साहाय्य",
    description_en:
      "Assistance with movement, transfers, or accessibility needs.",
    description_ja: "移動や着席などアクセシビリティのお手伝いを要請します。",
    description_zh: "協助移動、就座或無障礙需求。",
    description_hi: "आवागमन, स्थानांतरण या सुलभता संबंधी आवश्यकताओं में सहायता।",
    description_ta: "நகர்தல் அல்லது அணுகல் தேவைகளுக்கான உதவி.",
    description_mr: "हालचाल, बसणे किंवा विशेष सुलभतेसाठी साहाय्य.",
  },
  safety_concern: {
    intent_id: "safety_concern",
    priority: "URGENT",
    label_en: "Safety Concern",
    label_ja: "安全上の懸念・確認",
    label_zh: "安全疑慮與確認",
    label_hi: "सुरक्षा चिंता",
    label_ta: "பாதுகாப்புக் கவலை",
    label_mr: "सुरक्षा चिंता",
    description_en: "Passenger reports a safety, seatbelt, or cabin hazard.",
    description_ja: "安全上の懸念事項について乗務員へ報告します。",
    description_zh: "向機組人員通報安全問題或客艙狀況。",
    description_hi: "यात्री सुरक्षा, सीटबेल्ट या केबिन खतरे की रिपोर्ट करते हैं।",
    description_ta: "பயணி பாதுகாப்பு அல்லது கேபின் ஆபத்து குறித்து தெரிவிக்கிறார்.",
    description_mr: "प्रवासी सुरक्षा, सीटबेल्ट किंवा धोक्याची तक्रार करतात.",
  },
  motion_sickness: {
    intent_id: "motion_sickness",
    priority: "URGENT",
    label_en: "Motion Sickness Care",
    label_ja: "乗り物酔いケア",
    label_zh: "暈機不適照護",
    label_hi: "मोशन सिकनेस देखभाल",
    label_ta: "பயணக் குமட்டல் கவனிப்பு",
    label_mr: "मोशन सिकनेस साहाय्य",
    description_en: "Passenger requests motion sickness bag, relief, or care.",
    description_ja: "乗り物酔いのケアやエチケット袋を要請します。",
    description_zh: "請求暈機清潔袋或不適照護。",
    description_hi: "यात्री मोशन सिकनेस बैग, राहत या देखभाल का अनुरोध करते हैं।",
    description_ta: "பயணி குமட்டல் பை அல்லது நிவாரணத்தைக் கோருகிறார்.",
    description_mr: "प्रवासी मळमळ किंवा अस्वस्थतेसाठी मदतीची विनंती करतात.",
  },
  // Routine (11)
  water_request: {
    intent_id: "water_request",
    priority: "ROUTINE",
    label_en: "Water",
    label_ja: "お水",
    label_zh: "飲用水",
    label_hi: "पीने का पानी",
    label_ta: "குடிநீர்",
    label_mr: "पिण्याचे पाणी",
    description_en: "Request fresh drinking water (cold, room temp, or warm).",
    description_ja: "お水（冷水・常温・白湯）をご用意します。",
    description_zh: "提供飲用水（冷水、常溫或溫熱）。",
    description_hi: "ताज़ा पीने का पानी (ठंडा, सामान्य या गुनगुना)।",
    description_ta: "தூய குடிநீர் (குளிர்ந்த, சாதாரண அல்லது வெதுவெதுப்பான).",
    description_mr: "ताजे पिण्याचे पाणी (थंड, सामान्य किंवा कोमट).",
  },
  blanket_request: {
    intent_id: "blanket_request",
    priority: "ROUTINE",
    label_en: "Blanket",
    label_ja: "毛布",
    label_zh: "毛毯",
    label_hi: "कंबल",
    label_ta: "போர்வை",
    label_mr: "ब्लँकेट",
    description_en: "Request a clean cabin blanket for comfort.",
    description_ja: "快適にお過ごしいただくための毛布をご用意します。",
    description_zh: "為您提供舒適潔淨的客艙毛毯。",
    description_hi: "आपकी सुविधा के लिए स्वच्छ केबिन कंबल।",
    description_ta: "உங்கள் வசதிக்காகத் தூய்மையான கேபின் போர்வை.",
    description_mr: "आपल्या सोयीसाठी स्वच्छ केबिन ब्लँकेट.",
  },
  pillow_request: {
    intent_id: "pillow_request",
    priority: "ROUTINE",
    label_en: "Pillow",
    label_ja: "枕",
    label_zh: "枕頭",
    label_hi: "तकिया",
    label_ta: "தலையணை",
    label_mr: "उशी",
    description_en: "Request a supportive cabin pillow for rest.",
    description_ja: "休息用のお座席枕をご用意します。",
    description_zh: "為您提供舒適休憩的客艙枕頭。",
    description_hi: "उड़ान में विश्राम के लिए आरामदायक तकिया।",
    description_ta: "பயணத்தின் போது ஓய்வெடுக்க வசதியான தலையணை.",
    description_mr: "विमानात विश्रांतीसाठी आरामदायी उशी.",
  },
  bag_help: {
    intent_id: "bag_help",
    priority: "ROUTINE",
    label_en: "Cabin Baggage Help",
    label_ja: "手荷物のお手伝い",
    label_zh: "隨身行李協助",
    label_hi: "सामान रखने में सहायता",
    label_ta: "கைப்பை உதவி",
    label_mr: "सामान ठेवण्यास मदत",
    description_en: "Request assistance with overhead locker storage.",
    description_ja: "頭上荷物棚の収納や取り出しをお手伝いします。",
    description_zh: "協助頭頂行李艙收納或取件。",
    description_hi: "ओवरहेड लॉकर में सामान रखने या निकालने में सहायता।",
    description_ta: "மேலடுக்கு பெட்டகத்தில் பைகளை வைக்க உதவி.",
    description_mr: "डोक्यावरील लॉकरमध्ये सामान ठेवण्यासाठी मदत.",
  },
  headphone_request: {
    intent_id: "headphone_request",
    priority: "ROUTINE",
    label_en: "Headphones",
    label_ja: "ヘッドホン",
    label_zh: "耳機",
    label_hi: "हेडफ़ोन",
    label_ta: "ஹெட்போன்கள்",
    label_mr: "हेडफोन",
    description_en: "Request in-flight entertainment headphones or adapter.",
    description_ja: "機内エンターテインメント用ヘッドホンをお届けします。",
    description_zh: "提供機上娛樂系統耳機或轉接頭。",
    description_hi: "मनोरंजन प्रणाली के लिए हेडफ़ोन या एडाप्टर का अनुरोध करें।",
    description_ta: "பொழுதுபோக்கு அமைப்புக்கான ஹெட்போன்கள்.",
    description_mr: "मनोरंजन यंत्रणेसाठी हेडफोन किंवा अडॅप्टर.",
  },
  meal_inquiry: {
    intent_id: "meal_inquiry",
    priority: "ROUTINE",
    label_en: "Meal Inquiry",
    label_ja: "お食事のお問い合わせ",
    label_zh: "餐點諮詢",
    label_hi: "भोजन संबंधी पूछताछ",
    label_ta: "உணவு பற்றிய விசாரணை",
    label_mr: "जेवणाविषयी विचारणा",
    description_en: "Inquire about meal schedule or dietary options.",
    description_ja: "機内食の配膳予定やお食事内容についてお尋ねします。",
    description_zh: "詢問機上餐點供應時間或菜單內容。",
    description_hi: "भोजन समय या आहार विकल्पों के बारे में पूछें।",
    description_ta: "உணவு நேரம் அல்லது விருப்பங்கள் பற்றி கேளுங்கள்.",
    description_mr: "जेवणाची वेळ किंवा आहाराच्या पर्यायांबद्दल विचारा.",
  },
  tea_coffee: {
    intent_id: "tea_coffee",
    priority: "ROUTINE",
    label_en: "Tea or Coffee",
    label_ja: "お茶・コーヒー",
    label_zh: "茶飲或咖啡",
    label_hi: "चाय या कॉफ़ी",
    label_ta: "தேநீர் அல்லது காபி",
    label_mr: "चहा किंवा कॉफी",
    description_en: "Request Japanese green tea, black tea, or coffee.",
    description_ja: "日本茶（緑茶）・紅茶・ホットコーヒーをご用意します。",
    description_zh: "提供日本綠茶、紅茶或熱咖啡。",
    description_hi: "हरी चाय, काली चाय या गर्म कॉफ़ी का अनुरोध करें।",
    description_ta: "கிரீன் டீ, பிளாக் டீ அல்லது சூடான காபி.",
    description_mr: "ग्रीन टी, ब्लॅक टी किंवा गरम कॉफी.",
  },
  lavatory_assist: {
    intent_id: "lavatory_assist",
    priority: "ROUTINE",
    label_en: "Lavatory Assistance",
    label_ja: "お手洗いのご案内",
    label_zh: "洗手間引導協助",
    label_hi: "शौचालय मार्गदर्शन",
    label_ta: "கழிவறை உதவி",
    label_mr: "शौचालय साहाय्य",
    description_en:
      "Request assistance or status inquiry regarding lavatories.",
    description_ja: "お手洗いの空き状況やお席からのご案内を要請します。",
    description_zh: "查詢洗手間使用狀態或引導協助。",
    description_hi: "शौचालय की स्थिति या जाने में सहायता का अनुरोध करें।",
    description_ta: "கழிவறை இருப்பு அல்லது வழிகாட்டுதல் உதவி.",
    description_mr: "शौचालय उपलब्धता किंवा जाण्यासाठी साहाय्य.",
  },
  seat_issue: {
    intent_id: "seat_issue",
    priority: "ROUTINE",
    label_en: "Seat Controls / Tray Table",
    label_ja: "座席・テーブルの不調",
    label_zh: "座位控制與餐桌調整",
    label_hi: "सीट नियंत्रण / ट्रे टेबल",
    label_ta: "இருக்கை கட்டுப்பாடுகள் / மேஜை",
    label_mr: "सीट नियंत्रणे / ट्रे टेबल",
    description_en:
      "Report a reclining control, tray table, or reading light issue.",
    description_ja: "リクライニングやテーブル、読書灯の不調をご報告します。",
    description_zh: "回報座椅傾斜、餐桌或閱讀燈問題。",
    description_hi: "सीट रिक्लाइन, ट्रे टेबल या रीडिंग लाइट समस्या बताएं।",
    description_ta: "இருக்கை சாய்வு, மேஜை அல்லது விளக்கு பிரச்சனை.",
    description_mr: "सीट, ट्रे टेबल किंवा वाचन दिव्याची अडचण सांगा.",
  },
  customs_form: {
    intent_id: "customs_form",
    priority: "ROUTINE",
    label_en: "Customs / Immigration Form",
    label_ja: "税関申告書・入国カード",
    label_zh: "海關申報單與入境卡",
    label_hi: "सीमा शुल्क / आव्रजन फॉर्म",
    label_ta: "சுங்க / குடியேற்ற படிவம்",
    label_mr: "सीमा शुल्क / इमिग्रेशन फॉर्म",
    description_en: "Request an immigration card or pen for documentation.",
    description_ja: "入国カード・税関申告書や筆記用具をご用意します。",
    description_zh: "索取入境卡、海關申報單或填寫用筆。",
    description_hi: "आव्रजन कार्ड या लिखने के लिए पेन का अनुरोध करें।",
    description_ta: "குடியேற்ற அட்டை அல்லது எழுதுகோல் கோரவும்.",
    description_mr: "इमिग्रेशन कार्ड किंवा पेनची विनंती करा.",
  },
  baby_care: {
    intent_id: "baby_care",
    priority: "ROUTINE",
    label_en: "Baby Care Assistance",
    label_ja: "乳幼児サポート",
    label_zh: "嬰幼兒照護協助",
    label_hi: "शिशु देखभाल सहायता",
    label_ta: "குழந்தை பராமரிப்பு உதவி",
    label_mr: "शिशू काळजी साहाय्य",
    description_en:
      "Request hot water for formula, infant belt, or diaper disposal.",
    description_ja: "調乳用のお湯や乳幼児用ベルトなどのお手伝いを要請します。",
    description_zh: "請求沖泡奶粉熱水、嬰兒安全帶或相關協助。",
    description_hi: "फॉर्मूला के लिए गर्म पानी, शिशु बेल्ट या डायपर सहायता।",
    description_ta: "சூடான தண்ணீர் அல்லது குழந்தை பாதுகாப்பு பெல்ட் உதவி.",
    description_mr: "गरम पाणी, बाळ सुरक्षा बेल्ट किंवा इतर मदत.",
  },
}
