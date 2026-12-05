import type { RequestCategory } from "../types"
import { isCrewRoute } from "../utils/routes"

/**
 * SoraLink Real Backend API Service Client
 * Connects React frontend directly to Flask backend endpoints (backend/soralink/routes)
 */

export interface ApiResponse<T = any> {
  ok: boolean
  data?: T
  error?: {
    code: string
    message: string
  }
}

type SessionRole = "passenger" | "crew"
const sessionVersion = { passenger: 0, crew: 0 }

export function getSessionToken(role: SessionRole) {
  return role === "crew"
    ? sessionStorage.getItem("soralink_crew_token")
    : localStorage.getItem("soralink_passenger_token")
}

export function clearBrowserSession(role: SessionRole) {
  sessionVersion[role]++
  if (role === "crew") {
    sessionStorage.removeItem("soralink_crew_token")
    sessionStorage.removeItem("soralink_crew_auth")
  } else {
    localStorage.removeItem("soralink_passenger_token")
    localStorage.removeItem("soralink_passenger_seat")
  }
  localStorage.removeItem("soralink_canonical_requests")
  localStorage.removeItem("soralink_active_broadcast")
}

async function request<T = any>(
  path: string,
  options: RequestInit = {},
  sessionRole?: SessionRole,
): Promise<T> {
  const headers = new Headers(options.headers || {})
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }

  const isFollowUp = path.endsWith("/follow_up")
  const isCrewPath = (path.startsWith("/api/crew") && !isFollowUp) || path === "/api/auth/crew"
  const isPassengerPath = isFollowUp || path.startsWith("/api/passenger") || path.startsWith("/api/requests")
    || path.startsWith("/api/voice_request") || path === "/api/auth/passenger"
  const role = sessionRole ?? (isCrewPath || (!isPassengerPath && isCrewRoute()) ? "crew" : "passenger")
  const version = sessionVersion[role]
  const token = getSessionToken(role)
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`)
  }

  const login = path === "/api/auth/passenger" || path === "/api/auth/crew"
  const res = await fetch(path, { ...options, headers, credentials: token || login ? "include" : "omit" })

  let json: ApiResponse<T>
  try {
    json = await res.json()
  } catch (err) {
    throw new Error(`Server returned non-JSON response (${res.status})`)
  }

  if (path !== "/api/auth/logout" && (version !== sessionVersion[role] || token !== getSessionToken(role))) {
    throw new DOMException("The browser session changed", "AbortError")
  }
  if (!res.ok || json.ok === false) {
    const errorMsg = json?.error?.message || `Request failed with status ${res.status}`
    const error = new Error(errorMsg) as Error & { code?: string; status?: number }
    error.code = json?.error?.code || "UNKNOWN_ERROR"
    error.status = res.status
    throw error
  }

  const sessionTokenHeader = res.headers.get("X-Session-Token")
  if (sessionTokenHeader) {
    if (role === "crew") sessionStorage.setItem("soralink_crew_token", sessionTokenHeader)
    else localStorage.setItem("soralink_passenger_token", sessionTokenHeader)
  }

  return json.data as T
}

export const api = {
  // Authentication
  async loginPassenger(seat_label: string, invite_code: string) {
    const res = await request<{ role: string; seat_label: string; session_id: string; token?: string }>(
      "/api/auth/passenger",
      {
        method: "POST",
        body: JSON.stringify({
          seat_label: seat_label.trim().toUpperCase(),
          demo_code: invite_code.trim(),
          invite_code: invite_code.trim(),
        }),
      }
    )
    if (res.token) {
      try {
        localStorage.setItem("soralink_passenger_token", res.token)
      } catch {}
    }
    return res
  },

  async loginCrew(crew_pin: string) {
    const res = await request<{ role: string; crew_id: string; session_id: string; token?: string }>(
      "/api/auth/crew",
      {
        method: "POST",
        body: JSON.stringify({
          username: "crew_demo",
          password: crew_pin.trim(),
          crew_pin: crew_pin.trim(),
          crew_code: crew_pin.trim(),
        }),
      }
    )
    if (res.token) {
      try {
        sessionStorage.setItem("soralink_crew_token", res.token)
      } catch {}
    }
    return res
  },

  async getMe() {
    return request<{
      role: "passenger" | "crew"
      session_id: string
      seat_label?: string
      crew_id?: string
      session: {
        id: string
        role: string
        seat_label?: string
        created_at_ms: number
        expires_at_ms: number
      }
    }>("/api/auth/me", { method: "GET" })
  },

  async logout(role: SessionRole) {
    const pending = request<{ logged_out: boolean }>("/api/auth/logout", { method: "POST" }, role)
    clearBrowserSession(role)
    if (!(await pending)?.logged_out) throw new Error("Server logout was not confirmed")
  },

  // Passenger state & requests
  async getPassengerState() {
    return request<{
      seat_label: string
      session: any
      requests: any[]
      active_broadcasts: any[]
    }>("/api/passenger/state", { method: "GET" })
  },

  async cancelRequest(requestId: string) {
    return request<{ request: unknown }>(`/api/requests/${encodeURIComponent(requestId)}/cancel`, { method: "POST" })
  },

  async createRequest(
    intent_id: string,
    client_request_id?: string,
    attributes: Record<string, string> = {},
    notes?: string | null,
  ) {
    return request<{
      request_id: string
      id: string
      seat_label: string
      intent_id: string
      status: string
      priority: string
      created_at: number
      notes: string | null
      request: any
    }>("/api/requests", {
      method: "POST",
      body: JSON.stringify({
        intent_id,
        client_request_id: client_request_id || `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        idempotency_key: client_request_id,
        attributes,
        notes,
      }),
    })
  },

  // Voice AI Preview Pipeline
  async uploadVoiceRequest(audioBlob: Blob, filename = "audio.webm", signal?: AbortSignal) {
    const formData = new FormData()
    formData.append("audio", audioBlob, filename)

    return request<{
      preview_id: string
      transcript: string
      language?: string
      intent_id: RequestCategory | null
      confidence: number
      needs_confirmation: boolean
      alternatives: Array<{
        intent_id: RequestCategory
        label: string
        priority: string
        confidence: number
      }>
      outcome: "SUGGESTED" | "REQUIRES_CHOICE" | "UNRELIABLE"
      attributes: Record<string, string>
      candidates: Array<{ intent_id: string; score: number }>
      requires_choice: boolean
      allow_none_of_these: boolean
    }>("/api/voice_request", {
      method: "POST",
      body: formData,
      signal,
    })
  },

  async confirmVoiceRequest(preview_id: string, intent_id: string, transcript: string) {
    return request<{
      request_id: string
      id: string
      seat_label: string
      intent_id: string
      status: string
      priority: string
      created_at: number
      request: any
    }>("/api/voice_request/confirm", {
      method: "POST",
      body: JSON.stringify({
        preview_id,
        intent_id,
        transcript,
      }),
    })
  },

  async rejectVoiceRequest(preview_id: string) {
    return request<{
      preview_id: string
      needs_visual_fallback: boolean
      intents: any[]
    }>("/api/voice_request/none_of_these", {
      method: "POST",
      body: JSON.stringify({ preview_id }),
    })
  },

  // Crew operations
  async getCrewRequests(include_completed = true) {
    return request<{ requests: any[] }>(
      `/api/crew/requests?include_completed=${include_completed ? "1" : "0"}`,
      { method: "GET" }
    )
  },

  async acknowledgeRequest(request_id: string, response_id?: string) {
    return request<{ request: any }>(
      `/api/crew/requests/${encodeURIComponent(request_id)}/acknowledge`,
      {
        method: "POST",
        body: JSON.stringify(response_id ? { response_id } : {}),
      }
    )
  },

  async completeRequest(request_id: string) {
    return request<{ request: any }>(
      `/api/crew/requests/${encodeURIComponent(request_id)}/complete`,
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    )
  },

  async requestFollowUp(request_id: string, message = "") {
    return request<{ request: any }>(
      `/api/crew/requests/${encodeURIComponent(request_id)}/follow_up`,
      {
        method: "POST",
        body: JSON.stringify({ message }),
      }
    )
  },

  // PA Announcements
  async getActiveBroadcasts() {
    return request<{ broadcasts: any[]; active_broadcasts: any[] }>(
      "/api/pa/active",
      { method: "GET" }
    )
  },

  async getCrewBroadcasts(include_inactive = false) {
    return request<{ broadcasts: any[] }>(
      `/api/crew/pa/broadcasts?include_inactive=${include_inactive ? "1" : "0"}`,
      { method: "GET" }
    )
  },

  async createBroadcast(pa_card_id: string, duration_seconds?: number) {
    return request<{
      broadcast_id: string
      id: string
      pa_card_id: string
      title: any
      body: any
      category: string
      active_status: boolean
      created_at_ms: number
      expires_at_ms: number
      broadcast: any
    }>("/api/crew/pa/broadcast", {
      method: "POST",
      body: JSON.stringify({
        pa_card_id,
        duration_seconds: duration_seconds || 180,
      }),
    })
  },

  async transcribeAnnouncement(audio: Blob, signal: AbortSignal) {
    const form = new FormData()
    form.append("audio", audio)
    return request<{ transcript: string }>("/api/crew/pa/transcribe", {
      method: "POST",
      body: form,
      signal,
    })
  },

  async createVoiceBroadcast(data: {
    title_en?: string
    text_en: string
    title_ja?: string
    text_ja?: string
    title_zh?: string
    text_zh?: string
    title_hi?: string
    text_hi?: string
    title_ta?: string
    text_ta?: string
    title_mr?: string
    text_mr?: string
    category?: string
    duration_seconds?: number
  }) {
    return request<{
      broadcast_id: string
      id: string
      pa_card_id: string
      title: string
      body: string
      category: string
      active_status: boolean
      created_at_ms: number
      expires_at_ms: number
      broadcast: any
    }>("/api/crew/pa/voice_broadcast", {
      method: "POST",
      body: JSON.stringify(data),
    })
  },

  async endBroadcast(broadcast_id: string) {
    return request<{ broadcast: any; broadcast_id: string; ended_at: number }>(
      "/api/crew/pa/end",
      {
        method: "POST",
        body: JSON.stringify({ broadcast_id }),
      }
    )
  },
}
