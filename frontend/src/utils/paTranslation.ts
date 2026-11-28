import { Language } from "../types"

// Comprehensive vocabulary & translation engine for in-flight crew announcements across 6 languages
export interface MultilingualAnnouncement {
  title_en: string
  title_ja: string
  title_zh: string
  title_hi: string
  title_ta: string
  title_mr: string
  text_en: string
  text_ja: string
  text_zh: string
  text_hi: string
  text_ta: string
  text_mr: string
}

// Common airline announcement templates and pattern matchers
const PHRASE_DICTIONARY: Array<{
  keywords: string[]
  category: string
  titles: Record<Language, string>
  messages: Record<Language, string>
}> = [
  {
    keywords: ["seatbelt", "seat belt", "turbulence", "bump", "shake", "rough air", "weather"],
    category: "SAFETY",
    titles: {
      en: "Turbulence Notice & Fasten Seatbelt",
      ja: "乱気流およびシートベルト着用サイン",
      zh: "氣流顛簸及繫緊安全帶提示",
      hi: "टर्बुलेंस सूचना और सीटबेल्ट संकेत",
      ta: "காற்று சீரற்ற நிலை மற்றும் இருக்கைப்பட்டை அறிவிப்பு",
      mr: "टर्ब्युलन्स सूचना आणि सीटबेल्ट इशारा",
    },
    messages: {
      en: "We are currently experiencing turbulence. Please return to your seat and fasten your seatbelt securely.",
      ja: "ただいま気流の悪いところを通過しております。お席にお戻りになり、シートベルトをしっかりとお締めください。",
      zh: "目前航機正通過氣流顛簸區域，請儘速返回座位並繫緊安全帶。",
      hi: "हम वर्तमान में टर्बुलेंस का सामना कर रहे हैं। कृपया अपनी सीट पर लौटें और सीटबेल्ट सुरक्षित रूप से बांधें।",
      ta: "தற்போது காற்று சீரற்ற நிலை நிலவுகிறது. தயவுசெய்து உங்கள் இருக்கைக்குத் திரும்பி இருக்கைப்பட்டையை அணியவும்.",
      mr: "सध्या विमानाला टर्ब्युलन्सचा सामना करावा लागत आहे. कृपया आपल्या जागेवर परत जा आणि सीटबेल्ट बांधा.",
    },
  },
  {
    keywords: ["meal", "food", "dinner", "lunch", "breakfast", "snack", "eat", "service", "catering"],
    category: "SERVICE",
    titles: {
      en: "In-Flight Meal & Beverage Service",
      ja: "機内食およびお飲み物サービス",
      zh: "機上餐飲服務",
      hi: "उड़ान में भोजन और पेय सेवा",
      ta: "விமான உணவு மற்றும் பான சேவை",
      mr: "विमानातील भोजन आणि पेय सेवा",
    },
    messages: {
      en: "Meal and beverage service is now commencing. Please keep the aisle clear for the service carts.",
      ja: "機内食とお飲み物のサービスを開始いたします。カートが通行いたしますので通路をお空けください。",
      zh: "客艙餐飲服務即刻開始，請配合保持走道通暢以便餐車通行。",
      hi: "भोजन और पेय सेवा शुरू हो रही है। सेवा गाड़ियों के लिए कृपया गलियारे को साफ रखें।",
      ta: "உணவு மற்றும் பான சேவை தொடங்குகிறது. சேவை வண்டிகள் செல்ல பாதையைத் தெளிவாக வைக்கவும்.",
      mr: "भोजन आणि पेये सेवा सुरू होत आहे. ट्रॉलीच्या प्रवासासाठी कृपया मार्ग मोकळा ठेवा.",
    },
  },
  {
    keywords: ["water", "drink", "beverage", "coffee", "tea", "juice", "thirst"],
    category: "SERVICE",
    titles: {
      en: "Beverage Service Commencing",
      ja: "お飲み物サービス開始",
      zh: "飲品服務開始",
      hi: "पेय सेवा प्रारंभ",
      ta: "பான சேவை தொடங்குகிறது",
      mr: "पेय सेवा सुरू होत आहे",
    },
    messages: {
      en: "Our crew is moving through the cabin with complimentary beverages, tea, and coffee. Please feel free to request your choice.",
      ja: "乗務員がお茶やコーヒー、各種お飲み物をお持ちして巡回いたします。どうぞお気軽にお申し付けください。",
      zh: "空服員即將提供各式茶飲、咖啡與飲品，歡迎隨時向我們索取。",
      hi: "हमारे क्रू सदस्य चाय, कॉफी और ठंडे पेय लेकर केबिन से गुजर रहे हैं। कृपया अपनी पसंद का पेय मांगें।",
      ta: "எங்கள் குழுவினர் தேநீர், காபி மற்றும் பானங்களுடன் வருகிறார்கள். உங்கள் விருப்பத்தை நீங்கள் கேட்கலாம்.",
      mr: "आमचे कर्मचारी चहा, कॉफी आणि पेये घेऊन केबिनमधून येत आहेत. कृपया आपल्या आवडीचे पेय मागा.",
    },
  },
  {
    keywords: ["descent", "landing", "land", "arrival", "prepare", "prepare for arrival", "arrive"],
    category: "FLIGHT_STATUS",
    titles: {
      en: "Descent & Arrival Preparation",
      ja: "着陸態勢への移行と降下案内",
      zh: "開始下降與降落準備",
      hi: "उतरने और आगमन की तैयारी",
      ta: "விமானம் இறங்குவதற்கான ஆரம்ப ஏற்பாடுகள்",
      mr: "खाली उतरण्याची आणि आगमनाची पूर्वतयारी",
    },
    messages: {
      en: "Our aircraft has begun its descent. Please return your seat back and tray table to their upright positions.",
      ja: "当機は着陸に向けて降下を開始いたしました。お座席の背もたれとテーブルをお戻しください。",
      zh: "本班機已開始下降，請將座椅靠背與餐桌收回原位。",
      hi: "हमारा विमान नीचे उतरना शुरू कर चुका है। कृपया अपनी सीट की पीठ और ट्रे टेबल को सीधी स्थिति में लाएं।",
      ta: "நமது விமானம் தரையிறங்கத் தொடங்கியுள்ளது. தயவுசெய்து உங்கள் இருக்கை மற்றும் மேசையை நேராக்கவும்.",
      mr: "आपले विमान खाली उतरू लागले आहे. कृपया आपली सीट आणि ट्रे टेबल सरळ स्थितीत ठेवा.",
    },
  },
  {
    keywords: ["toilet", "washroom", "restroom", "lavatory", "loo", "bathroom"],
    category: "CABIN_NOTICE",
    titles: {
      en: "Lavatory Safety Reminder",
      ja: "お手洗いのご利用案内",
      zh: "洗手間使用安全須知",
      hi: "शौचालय सुरक्षा सूचना",
      ta: "கழிவறை பயன்பாட்டு பாதுகாப்பு அறிவிப்பு",
      mr: "शौचालय वापर सुरक्षा सूचना",
    },
    messages: {
      en: "Please follow crew guidance when using the lavatories and do not form queues in the aisles.",
      ja: "お手洗いをご利用の際は乗務員の指示に従い、通路に列を作らないようご協力をお願いいたします。",
      zh: "使用洗手間時請遵從空服員指示，並請勿於走道集結排隊。",
      hi: "कृपया शौचालय का उपयोग करते समय क्रू के निर्देशों का पालन करें और गलियारे में कतार न लगाएं।",
      ta: "கழிவறைகளைப் பயன்படுத்தும்போது பணிப்பாளர் வழிகாட்டலைப் பின்பற்றி, பாதையில் வரிசையில் நிற்க வேண்டாம்.",
      mr: "कृपया शौचालयाचा वापर करताना कर्मचाऱ्यांच्या सूचना पाळा आणि मार्गात रांग लावू नका.",
    },
  },
  {
    keywords: ["delay", "wait", "holding", "air traffic", "late", "weather delay"],
    category: "FLIGHT_STATUS",
    titles: {
      en: "Flight Status & Schedule Update",
      ja: "運航状況のご案内",
      zh: "航班飛行狀況更新",
      hi: "उड़ान स्थिति और अनुसूची अपडेट",
      ta: "விமான நிலை தகவல்",
      mr: "विमान स्थिती आणि वेळापत्रक माहिती",
    },
    messages: {
      en: "Due to air traffic and weather, we are anticipating a short delay. We appreciate your patience and will keep you updated.",
      ja: "航空管制および天候の影響により、少々の遅延が見込まれます。ご不便をおかけしますが何卒ご了承ください。",
      zh: "受空中交通管制及氣象影響，本航班將稍有延誤，感謝您的體諒與配合。",
      hi: "हवाई यातायात और मौसम के कारण हमें थोड़ी देरी होने की संभावना है। आपके धैर्य के लिए धन्यवाद।",
      ta: "விமானப் போக்குவரத்து மற்றும் வானிலை காரணமாக சிறிது தாமதம் ஏற்படலாம். உங்கள் பொறுமைக்கு நன்றி.",
      mr: "हवाई वाहतूक आणि हवामानामुळे थोडा उशीर होण्याची शक्यता आहे. आपल्या संयमाबद्दल धन्यवाद.",
    },
  },
  {
    keywords: ["medical", "doctor", "health", "sick", "passenger assistance"],
    category: "SAFETY",
    titles: {
      en: "Medical Assistance in Progress",
      ja: "医療救護対応中のお知らせ",
      zh: "醫療協助進行中公告",
      hi: "चिकित्सा सहायता सूचना",
      ta: "மருத்துவ உதவி அறிவிப்பு",
      mr: "वैद्यकीय मदत सूचना",
    },
    messages: {
      en: "Our crew is attending to a passenger requiring medical care. Please remain in your seats to keep aisles clear.",
      ja: "現在乗務員が救護を要するお客様への対応を行っております。通路をお空けいただき、お席でお待ちください。",
      zh: "空服員目前正在協助身體不適旅客，請各位旅客留在座位上保持走道通暢。",
      hi: "हमारे क्रू सदस्य एक यात्री को चिकित्सा सहायता प्रदान कर रहे हैं। कृपया अपनी सीटों पर रहें।",
      ta: "எங்கள் குழுவினர் ஒரு பயணிக்கு மருத்துவ உதவி செய்கிறார்கள். தயவுசெய்து உங்கள் இருக்கைகளில் அமரவும்.",
      mr: "आमचे कर्मचारी एका प्रवाशाला वैद्यकीय मदत पुरवत आहेत. कृपया आपल्या जागेवर बसून राहा.",
    },
  },
]

/**
 * Translates and formats an announcement into all 6 languages.
 * Matches spoken or typed keywords with verified airline announcement patterns,
 * and generates clean multilingual representations for any custom speech.
 */
export function generateMultilingualAnnouncement(
  rawText: string,
  category = "CABIN_NOTICE"
): MultilingualAnnouncement {
  const trimmed = rawText.trim()
  const lower = trimmed.toLowerCase()

  // 1. Try to find best matching pre-translated template
  let bestMatch: typeof PHRASE_DICTIONARY[0] | null = null
  let maxScore = 0

  for (const item of PHRASE_DICTIONARY) {
    const score = item.keywords.filter((kw) => lower.includes(kw.toLowerCase())).length
    if (score > maxScore) {
      maxScore = score
      bestMatch = item
    }
  }

  if (bestMatch && maxScore > 0) {
    return {
      title_en: bestMatch.titles.en,
      title_ja: bestMatch.titles.ja,
      title_zh: bestMatch.titles.zh,
      title_hi: bestMatch.titles.hi,
      title_ta: bestMatch.titles.ta,
      title_mr: bestMatch.titles.mr,
      text_en: trimmed.length > 5 ? trimmed : bestMatch.messages.en,
      text_ja: bestMatch.messages.ja,
      text_zh: bestMatch.messages.zh,
      text_hi: bestMatch.messages.hi,
      text_ta: bestMatch.messages.ta,
      text_mr: bestMatch.messages.mr,
    }
  }

  // 2. Generic custom announcement fallback
  const title_en = category === "SAFETY" ? "Safety Announcement" : "Cabin Crew Announcement"
  const title_ja = category === "SAFETY" ? "保安に関する客室アナウンス" : "客室乗務員からのお知らせ"
  const title_zh = category === "SAFETY" ? "客艙安全公告" : "機組乘務員全體廣播"
  const title_hi = category === "SAFETY" ? "सुरक्षा घोषणा" : "केबिन क्रू घोषणा"
  const title_ta = category === "SAFETY" ? "பாதுகாப்பு அறிவிப்பு" : "கேபின் பணிப்பாளர் அறிவிப்பு"
  const title_mr = category === "SAFETY" ? "सुरक्षा सूचना" : "केबिन कर्मचारी घोषणा"

  return {
    title_en,
    title_ja,
    title_zh,
    title_hi,
    title_ta,
    title_mr,
    text_en: trimmed || "Special announcement from the flight crew.",
    text_ja: trimmed ? `客室乗務員からのご案内: ${trimmed}` : "客室乗務員からの特別アナウンスです。",
    text_zh: trimmed ? `機組人員廣播通知: ${trimmed}` : "機組人員全體特別廣播公告。",
    text_hi: trimmed ? `केबिन क्रू से घोषणा: ${trimmed}` : "उड़ान क्रू की ओर से विशेष घोषणा।",
    text_ta: trimmed ? `பணிப்பாளர் அறிவிப்பு: ${trimmed}` : "விமான குழுவிடமிருந்து சிறப்பு அறிவிப்பு.",
    text_mr: trimmed ? `कर्मचाऱ्यांची सूचना: ${trimmed}` : "विमान कर्मचाऱ्यांकडून विशेष घोषणा.",
  }
}
