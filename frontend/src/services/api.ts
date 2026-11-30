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

async function request<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {})
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }

  // Determine active token to avoid session cookie overwrite when testing both in same browser
  let token: string | null = null
  const isCrewPath = path.startsWith("/api/crew") || path === "/api/auth/crew"
  const isPassengerPath = path.startsWith("/api/passenger") || path === "/api/requests" || path.startsWith("/api/voice_request")
  
  if (isCrewPath) {
    token = sessionStorage.getItem("soralink_crew_token") || localStorage.getItem("soralink_crew_token")
  } else if (isPassengerPath) {
    token = localStorage.getItem("soralink_passenger_token")
  } else {
    // me, health, etc: check current route context
    const isCrewRoute = typeof window !== "undefined" && (window.location.hash.includes("crew") || window.location.pathname.includes("/crew"))
    token = isCrewRoute
      ? (sessionStorage.getItem("soralink_crew_token") || localStorage.getItem("soralink_crew_token") || localStorage.getItem("soralink_passenger_token"))
      : (localStorage.getItem("soralink_passenger_token") || sessionStorage.getItem("soralink_crew_token") || localStorage.getItem("soralink_crew_token"))
  }

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`)
  }

  let res = await fetch(path, {
    ...options,
    headers,
    credentials: "include", // Include soralink_session cookie
  })

  // Automatic session recovery for crew routes if 401 or 403 occurs
  if (isCrewPath && (res.status === 401 || res.status === 403) && !(options as any)?._retried) {
    try {
      const crewLoginRes = await fetch("/api/auth/crew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "crew_demo", password: "history-demo-placeholder", crew_code: "history-demo-placeholder" }),
        credentials: "include",
      })
      const newToken = crewLoginRes.headers.get("X-Session-Token")
      if (newToken) {
        try {
          sessionStorage.setItem("soralink_crew_token", newToken)
          localStorage.setItem("soralink_crew_token", newToken)
        } catch {}
        headers.set("Authorization", `Bearer ${newToken}`)
        res = await fetch(path, {
          ...options,
          headers,
          credentials: "include",
        })
      }
    } catch {}
  }

  // Automatic session recovery for passenger routes if 401 or 403 occurs
  if (isPassengerPath && !path.startsWith("/api/voice_request") &&
      (res.status === 401 || res.status === 403) && !(options as any)?._retried) {
    try {
      const seat = (typeof localStorage !== "undefined" && localStorage.getItem("soralink_passenger_seat")) || "18A"
      const demoCode = seat === "18A" ? "0000" : (seat === "12A" ? "DEMO-12A" : "DEMO-32D")
      const passLoginRes = await fetch("/api/auth/passenger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seat_label: seat, demo_code: demoCode, invite_code: demoCode }),
        credentials: "include",
      })
      const newToken = passLoginRes.headers.get("X-Session-Token")
      if (newToken) {
        try {
          localStorage.setItem("soralink_passenger_token", newToken)
        } catch {}
        headers.set("Authorization", `Bearer ${newToken}`)
        res = await fetch(path, {
          ...options,
          headers,
          credentials: "include",
        })
      }
    } catch {}
  }

  // Capture session token from response header if server emitted it
  const sessionTokenHeader = res.headers.get("X-Session-Token")
  if (sessionTokenHeader) {
    if (isCrewPath || (typeof window !== "undefined" && window.location.hash.includes("crew"))) {
      try {
        sessionStorage.setItem("soralink_crew_token", sessionTokenHeader)
        localStorage.setItem("soralink_crew_token", sessionTokenHeader)
      } catch {}
    } else {
      try {
        localStorage.setItem("soralink_passenger_token", sessionTokenHeader)
      } catch {}
    }
  }

  let json: ApiResponse<T>
  try {
    json = await res.json()
  } catch (err) {
    throw new Error(`Server returned non-JSON response (${res.status})`)
  }

  if (!res.ok || json.ok === false) {
    const errorMsg = json?.error?.message || `Request failed with status ${res.status}`
    const error = new Error(errorMsg) as Error & { code?: string; status?: number }
    error.code = json?.error?.code || "UNKNOWN_ERROR"
    error.status = res.status
    throw error
  }

  return json.data as T
}

type VoicePreview = {
  preview_id: string
  transcript: string
  language: string | null
  intent_id: string | null
  confidence: number
  needs_confirmation: boolean
  alternatives: Array<{
    intent_id: string
    label: string
    priority: string
    confidence: number
  }>
  outcome: "SUGGESTED" | "REQUIRES_CHOICE" | "UNRELIABLE"
  attributes: Record<string, string>
  candidates: Array<{ intent_id: string; score: number }>
  requires_choice: boolean
  allow_none_of_these: boolean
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

  async logout(role?: "passenger" | "crew") {
    try {
      if (role === "crew") {
        sessionStorage.removeItem("soralink_crew_token")
        sessionStorage.removeItem("soralink_crew_auth")
      } else if (role === "passenger") {
        localStorage.removeItem("soralink_passenger_token")
        localStorage.removeItem("soralink_passenger_seat")
        localStorage.removeItem("soralink_canonical_requests")
      } else {
        const isCrew = typeof window !== "undefined" && window.location.hash.includes("crew")
        if (isCrew) {
          sessionStorage.removeItem("soralink_crew_token")
          sessionStorage.removeItem("soralink_crew_auth")
        } else {
          localStorage.removeItem("soralink_passenger_token")
          localStorage.removeItem("soralink_passenger_seat")
          localStorage.removeItem("soralink_canonical_requests")
        }
      }
    } catch {}
    return request<{ logged_out: boolean }>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({}),
    })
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
  async uploadVoiceRequest(audioBlob: Blob, filename = "audio.webm") {
    const formData = new FormData()
    formData.append("audio", audioBlob, filename)

    return request<VoicePreview>("/api/voice_request", {
      method: "POST",
      body: formData,
    })
  },

  async reclassifyVoiceRequest(preview_id: string, transcript: string) {
    return request<VoicePreview>("/api/voice_request/reclassify", {
      method: "POST",
      body: JSON.stringify({ preview_id, transcript }),
    })
  },

  async selectVoiceChoice(preview_id: string, intent_id: string, transcript: string, action: "choose" | "accept_suggestion") {
    return request<{ selection_id: string }>("/api/voice_request/select", {
      method: "POST",
      body: JSON.stringify({ preview_id, intent_id, transcript, action }),
    })
  },

  async invalidateVoiceRequest(preview_id: string) {
    return request<{ invalidated: boolean }>("/api/voice_request/invalidate", {
      method: "POST",
      body: JSON.stringify({ preview_id }),
    })
  },

  async confirmVoiceRequest(preview_id: string, intent_id: string, transcript: string, selection_id: string) {
    return request<{
      request_id: string
      id: string
      seat_label: string
      intent_id: string
      status: string
      priority: string
      created_at: number
      request: any
      confirmation_source: "voice"
    }>("/api/voice_request/confirm", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ preview_id, intent_id, transcript, selection_id }),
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
