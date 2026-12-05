import type { PassengerRequest, PABroadcast, RequestCategory } from "../types"
import { APPROVED_PA_CARDS } from "../data/canonicalData"
import { generateMultilingualAnnouncement } from "../utils/paTranslation"

export function newestRequestFirst(a: PassengerRequest, b: PassengerRequest) {
  return b.created_at_ms - a.created_at_ms || b.id.localeCompare(a.id)
}

export function mapBackendRequest(item: any): PassengerRequest {
  const intent_id = item.intent_id || "water_request"
  const cat = (intent_id as RequestCategory)
  return {
    id: item.id || item.request_id,
    seat_label: item.seat_label || "18A",
    intent_id,
    category: cat,
    priority: (item.priority?.toUpperCase() === "URGENT" ? "URGENT" : "ROUTINE"),
    title: item.title || intent_id.replace("_", " "),
    attributes: item.attributes || {},
    created_at_ms: item.created_at_ms || item.created_at || Date.now(),
    updated_at_ms: item.updated_at_ms || item.updated_at || Date.now(),
    status: (item.status?.toUpperCase() || "PENDING") as any,
    notes: item.notes || "",
    crew_reply_id: item.crew_reply_id,
    crew_reply_text_en: item.crew_reply_text_en,
    crew_reply_text_ja: item.crew_reply_text_ja,
  }
}

export function mergeRequestSnapshot(previous: PassengerRequest[], incoming: PassengerRequest[]) {
  const cancelled = new Map(previous.filter((item) => item.status === "CANCELLED").map((item) => [item.id, item]))
  return incoming.map((item) => cancelled.get(item.id) ?? item)
}

export function mapBackendBroadcast(item: any): PABroadcast {
  const card = APPROVED_PA_CARDS.find((c) => c.pa_card_id === item.pa_card_id)
  const title_en = item.title_en || card?.title_en || (typeof item.title === "string" ? item.title : item.title?.en || "Cabin Announcement")
  const text_en = item.text_en || card?.text_en || (typeof item.body === "string" ? item.body : item.body?.en || "")

  // Dynamic multilingual translation fallback if translations are not present on card or payload
  const fallbackTrans = (!card && (!item.text_ja || !item.text_hi))
    ? generateMultilingualAnnouncement(text_en, item.category || "CABIN_NOTICE")
    : null

  return {
    broadcast_id: item.id || item.broadcast_id || `pa_${Date.now()}`,
    pa_card_id: item.pa_card_id || card?.pa_card_id || "custom_announcement",
    category: item.category || card?.category || "CABIN_NOTICE",
    title_en,
    title_ja: item.title_ja || card?.title_ja || item.title?.ja || fallbackTrans?.title_ja || title_en,
    title_zh: item.title_zh || card?.title_zh || item.title?.zh || fallbackTrans?.title_zh || title_en,
    title_hi: item.title_hi || card?.title_hi || item.title?.hi || fallbackTrans?.title_hi || title_en,
    title_ta: item.title_ta || card?.title_ta || item.title?.ta || fallbackTrans?.title_ta || title_en,
    title_mr: item.title_mr || card?.title_mr || item.title?.mr || fallbackTrans?.title_mr || title_en,
    text_en,
    text_ja: item.text_ja || card?.text_ja || item.body?.ja || fallbackTrans?.text_ja || text_en,
    text_zh: item.text_zh || card?.text_zh || item.body?.zh || fallbackTrans?.text_zh || text_en,
    text_hi: item.text_hi || card?.text_hi || item.body?.hi || fallbackTrans?.text_hi || text_en,
    text_ta: item.text_ta || card?.text_ta || item.body?.ta || fallbackTrans?.text_ta || text_en,
    text_mr: item.text_mr || card?.text_mr || item.body?.mr || fallbackTrans?.text_mr || text_en,
    created_at_ms: item.created_at_ms || item.created_at || Date.now(),
    expires_at_ms: item.expires_at_ms || item.expires_at || (Date.now() + 180000),
    active_status: item.active_status === false ? "ENDED" : "ACTIVE",
  }
}
