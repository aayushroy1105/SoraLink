import React, { useState, useEffect, useCallback } from "react"
import {
  PassengerRequest,
  RequestCategory,
  Language,
  AppScreen,
  PABroadcast,
  CrewResponse,
} from "./types"
import { translations } from "./utils/translations"
import { INTENT_CATALOG, getIntentDisplay } from "./data/canonicalData"
import { Header } from "./components/Header"
import { PassengerLogin } from "./pages/PassengerLogin"
import { CrewLogin } from "./pages/CrewLogin"
import { CrewDashboard } from "./pages/CrewDashboard"
import { WifiOff } from "lucide-react"
import { playCabinChime, playSoftTap } from "./utils/audio"
import { api } from "./services/api"
import { socketService } from "./services/socket"
import { generateMultilingualAnnouncement } from "./utils/paTranslation"
import { mapBackendBroadcast, mapBackendRequest } from "./services/payloads"
import { isCrewRoute } from "./utils/routes"
import { useLiveSession } from "./hooks/useLiveSession"
import { PassengerHome } from "./pages/PassengerHome"

const INITIAL_REQUESTS: PassengerRequest[] = []

export default function App() {
  // Language state with localStorage persistence for EN, JA, ZH, HI, TA, MR
  const [currentLanguage, setCurrentLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem("soralink_language")
      if (saved && ["en", "ja", "zh", "hi", "ta", "mr"].includes(saved)) {
        return saved as Language
      }
    } catch {}
    return "en"
  })

  useEffect(() => {
    try {
      localStorage.setItem("soralink_language", currentLanguage)
    } catch {}
  }, [currentLanguage])

  // Authentication & session state
  const [passengerSeat, setPassengerSeat] = useState<string>(() => {
    try {
      return localStorage.getItem("soralink_passenger_seat") || ""
    } catch {
      return ""
    }
  })

  const [isCrewAuthenticated, setIsCrewAuthenticated] = useState<boolean>(
    () => {
      try {
        return sessionStorage.getItem("soralink_crew_auth") === "true"
      } catch {
        return false
      }
    },
  )

  // Truthful connectivity tracking
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== "undefined" ? navigator.onLine : true
  })

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)

    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [])

  // App screen state determined strictly by dedicated URL route and auth
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(() => {
    if (isCrewRoute()) {
      try {
        if (sessionStorage.getItem("soralink_crew_auth") === "true") {
          return "crew-dashboard"
        }
      } catch {}
      return "crew-login"
    }
    const savedSeat = (() => {
      try {
        return localStorage.getItem("soralink_passenger_seat")
      } catch {
        return null
      }
    })()
    return savedSeat ? "passenger-home" : "passenger-login"
  })

  // Listen to hash, popstate, and pushstate changes for dedicated crew routing
  useEffect(() => {
    const handleLocationChange = () => {
      if (isCrewRoute()) {
        try {
          const isAuth = sessionStorage.getItem("soralink_crew_auth") === "true"
          setCurrentScreen(isAuth ? "crew-dashboard" : "crew-login")
        } catch {
          setCurrentScreen("crew-login")
        }
      } else {
        try {
          const savedSeat = localStorage.getItem("soralink_passenger_seat")
          setCurrentScreen(savedSeat ? "passenger-home" : "passenger-login")
        } catch {
          setCurrentScreen("passenger-login")
        }
      }
    }

    window.addEventListener("hashchange", handleLocationChange)
    window.addEventListener("popstate", handleLocationChange)

    return () => {
      window.removeEventListener("hashchange", handleLocationChange)
      window.removeEventListener("popstate", handleLocationChange)
    }
  }, [isCrewAuthenticated, passengerSeat])

  // Accessibility / staff keyboard shortcut (Alt+C or Ctrl+Shift+C) to switch route
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.altKey && (e.key === "c" || e.key === "C")) ||
        (e.ctrlKey && e.shiftKey && (e.key === "c" || e.key === "C"))
      ) {
        e.preventDefault()
        if (isCrewRoute()) {
          window.location.hash = ""
        } else {
          window.location.hash = "crew"
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  // Programmatic helpers exposed on window for testing or script verification
  useEffect(() => {
    if (typeof window !== "undefined") {
      ;(window as any).navigateToCrew = () => {
        window.location.hash = "crew"
      }
      ;(window as any).navigateToPassenger = () => {
        window.location.hash = ""
      }
    }
  }, [])

  // Requests state adhering strictly to canonical RequestStatus (PENDING, ACKNOWLEDGED, COMPLETED, CANCELLED)
  const [requests, setRequests] = useState<PassengerRequest[]>(() => {
    try {
      const saved = localStorage.getItem("soralink_canonical_requests")
      if (saved) {
        return JSON.parse(saved) as PassengerRequest[]
      }
    } catch (e) {
      // fallback
    }
    return INITIAL_REQUESTS
  })

  // Active PA announcement broadcast state
  const [activeBroadcast, setActiveBroadcast] = useState<PABroadcast | null>(
    () => {
      try {
        const saved = localStorage.getItem("soralink_active_broadcast")
        if (saved) {
          const parsed = JSON.parse(saved) as PABroadcast
          if (
            parsed.expires_at_ms > Date.now() &&
            parsed.active_status === "ACTIVE"
          ) {
            return parsed
          }
        }
      } catch {
        // fallback
      }
      return null
    },
  )

  useLiveSession({
    setPassengerSeat,
    setCurrentScreen,
    setIsCrewAuthenticated,
    setRequests,
    setActiveBroadcast,
  })

  // Sync requests to storage for offline resiliency
  useEffect(() => {
    try {
      localStorage.setItem(
        "soralink_canonical_requests",
        JSON.stringify(requests),
      )
    } catch (e) {
      console.warn("Storage sync failed", e)
    }
  }, [requests])

  // Sync active PA broadcast to storage
  useEffect(() => {
    try {
      if (activeBroadcast && activeBroadcast.active_status === "ACTIVE" && activeBroadcast.expires_at_ms > Date.now()) {
        localStorage.setItem(
          "soralink_active_broadcast",
          JSON.stringify(activeBroadcast),
        )
      } else {
        localStorage.removeItem("soralink_active_broadcast")
      }
    } catch (e) {
      console.warn("Storage sync failed", e)
    }
  }, [activeBroadcast])

  // Heartbeat polling for crew queue (Master Implementation Plan Section 11.4)
  useEffect(() => {
    if (currentScreen !== "crew-dashboard") return

    const fetchQueue = () => {
      api.getCrewRequests(true)
        .then((res) => {
          if (res.requests) {
            setRequests(res.requests.map(mapBackendRequest))
          }
        })
        .catch(() => {})
    }

    fetchQueue()
    const timer = setInterval(fetchQueue, 2500)
    return () => clearInterval(timer)
  }, [currentScreen])

  // Heartbeat polling for passenger requests to ensure zero state divergence after login/reconnect
  useEffect(() => {
    if (currentScreen !== "passenger-home") return

    const fetchPassengerQueue = () => {
      api.getPassengerState()
        .then((state) => {
          if (state.requests) {
            setRequests((prev) => {
              const serverMapped = state.requests.map(mapBackendRequest)
              const serverIds = new Set(serverMapped.map((r: any) => r.id))
              const optimistic = prev.filter((r) => r.id.startsWith("req_") && !serverIds.has(r.id))
              return [...optimistic, ...serverMapped]
            })
          }
          if (state.active_broadcasts && state.active_broadcasts.length > 0) {
            setActiveBroadcast(mapBackendBroadcast(state.active_broadcasts[0]))
          } else if (state.active_broadcasts && state.active_broadcasts.length === 0) {
            setActiveBroadcast(null)
          }
        })
        .catch(() => {})
    }

    fetchPassengerQueue()
    const timer = setInterval(fetchPassengerQueue, 2500)
    return () => clearInterval(timer)
  }, [currentScreen, passengerSeat])

  // Sync passenger seat
  useEffect(() => {
    try {
      if (passengerSeat) {
        localStorage.setItem("soralink_passenger_seat", passengerSeat)
      } else {
        localStorage.removeItem("soralink_passenger_seat")
      }
    } catch {
      // fallback
    }
  }, [passengerSeat])

  // Sync active PA broadcast
  useEffect(() => {
    try {
      if (activeBroadcast) {
        localStorage.setItem(
          "soralink_active_broadcast",
          JSON.stringify(activeBroadcast),
        )
      } else {
        localStorage.removeItem("soralink_active_broadcast")
      }
    } catch {
      // fallback
    }
  }, [activeBroadcast])

  const [requestError, setRequestError] = useState("")

  // Passenger Request Creation: strictly sets PENDING status and sends to backend
  const handleCreateRequest = async (data: {
    category: RequestCategory
    subDetails: string
    notes: string
    attributes?: Record<string, string>
  }) => {
    setRequestError("")
    const display = getIntentDisplay(data.category, currentLanguage)
    const intentMeta = INTENT_CATALOG[data.category]
    const tempId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`

    const newRequest: PassengerRequest = {
      id: tempId,
      seat_label: passengerSeat || "18A",
      intent_id: data.category,
      category: data.category,
      priority:
        intentMeta?.priority ||
        display.priority ||
        (data.category === "accessibility_assist" ? "URGENT" : "ROUTINE"),
      title: `${display.label} (${display.subLabel})`,
      attributes: data.attributes || {},
      created_at_ms: Date.now(),
      updated_at_ms: Date.now(),
      status: "PENDING",
      notes: data.notes || "",
    }

    // Optimistic UI update
    setRequests((prev) => [newRequest, ...prev])

    const submit = async () => {
      const res = await api.createRequest(data.category, tempId, data.attributes, data.notes)
      if (res.id && res.id !== tempId) {
        setRequests((prev) => {
          if (prev.some((r) => r.id === res.id)) {
            return prev
              .filter((r) => r.id !== tempId)
              .map((r) => (r.id === res.id ? { ...r, notes: res.notes ?? "" } : r))
          }
          return prev.map((r) => (r.id === tempId ? { ...r, id: res.id, notes: res.notes ?? "" } : r))
        })
      }
    }

    try {
      await submit()
    } catch (error) {
      setRequests((prev) => prev.filter((request) => request.id !== tempId))
      setRequestError(error instanceof Error ? error.message : "Could not send the request.")
    }
  }

  // Section 7.5: Passenger can cancel only when PENDING
  const handleCancelRequest = (id: string) => {
    setRequests((prev) =>
      prev.map((r) =>
        r.id === id && r.status === "PENDING"
          ? { ...r, status: "CANCELLED" as const, updated_at_ms: Date.now() }
          : r,
      ),
    )
  }

  const updateCrewRequest = async (operation: Promise<{ request: unknown }>) => {
    setRequestError("")
    try {
      const { request } = await operation
      const updated = mapBackendRequest(request)
      setRequests((previous) => previous.map((item) => item.id === updated.id ? updated : item))
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Could not update the request.")
    }
  }

  const handleAcknowledgeRequest = (id: string) => updateCrewRequest(api.acknowledgeRequest(id))
  const handleCompleteRequest = (id: string) => updateCrewRequest(api.completeRequest(id))
  const handleSendReplyToRequest = (id: string, reply: CrewResponse) =>
    updateCrewRequest(api.acknowledgeRequest(id, reply.reply_id))

  const startBroadcast = async (operation: Promise<{ broadcast: unknown }>) => {
    setRequestError("")
    try {
      const { broadcast } = await operation
      setActiveBroadcast(mapBackendBroadcast(broadcast))
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Could not broadcast the announcement.")
    }
  }

  const handleStartBroadcast = (cardId: string, durationSeconds: number) =>
    startBroadcast(api.createBroadcast(cardId, durationSeconds))

  const handleStartCustomBroadcast = (draft: Parameters<typeof api.createVoiceBroadcast>[0]) =>
    startBroadcast(api.createVoiceBroadcast(draft))

  const handleEndBroadcast = useCallback(async () => {
    if (!activeBroadcast) return
    try {
      await api.endBroadcast(activeBroadcast.broadcast_id)
      setActiveBroadcast((previous) =>
        previous?.broadcast_id === activeBroadcast.broadcast_id ? null : previous
      )
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Could not end the announcement.")
    }
  }, [activeBroadcast])

  // Passenger requests isolation: only show current seat's requests to passenger
  const myRequests = requests.filter(
    (r) => r.seat_label === passengerSeat
  )

  // Active counts for the 4 canonical visual cards for this passenger
  const t = translations[currentLanguage]

  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-[#FAF8F3] flex flex-col relative text-[#202124]">
      {/* 
        Header with SoraLink branding, 6-language switcher, and sound toggle.
        The passenger and crew experiences are completely separated per Section 5.
      */}
      <Header
        currentLanguage={currentLanguage}
        onLanguageChange={setCurrentLanguage}
        seatLabel={passengerSeat}
        currentScreen={currentScreen}
        onLogoutCrew={() => {
          setIsCrewAuthenticated(false)
          setRequestError("")
          socketService.disconnect()
          api.logout("crew").catch(() => {})
          try {
            sessionStorage.removeItem("soralink_crew_auth")
            sessionStorage.removeItem("soralink_crew_token")
          } catch {}
          setCurrentScreen("crew-login")
          if (
            !window.location.hash.includes("crew") &&
            !window.location.pathname.includes("/crew")
          ) {
            window.location.hash = "crew"
          }
        }}
        onLogoutPassenger={() => {
          setPassengerSeat("")
          setRequestError("")
          setRequests([])
          socketService.disconnect()
          api.logout("passenger").catch(() => {})
          try {
            localStorage.removeItem("soralink_passenger_seat")
            localStorage.removeItem("soralink_passenger_token")
            localStorage.removeItem("soralink_canonical_requests")
          } catch {}
          setCurrentScreen("passenger-login")
        }}
      />

      {/* Truthful Offline Banner (Displayed only when device is actually offline) */}
      {!isOnline && (
        <div
          role="status"
          className="w-full bg-[#202124] text-white px-4 py-2 text-xs flex items-center justify-center gap-2 border-b border-[#C8102E]"
        >
          <WifiOff className="w-3.5 h-3.5 text-[#C8102E] shrink-0" />
          <span className="font-medium">{t.offlineNotice}</span>
        </div>
      )}

      {/* Screen Routing */}
      {requestError && (
        <p role="alert" className="px-4 py-2 text-sm text-red-800">{requestError}</p>
      )}

      {currentScreen === "passenger-login" ? (
        <PassengerLogin
          currentLanguage={currentLanguage}
          onLoginSuccess={(seat) => {
            setPassengerSeat(seat)
            const token = localStorage.getItem("soralink_passenger_token") || undefined
            socketService.reconnect(token)
            api.getPassengerState()
              .then((state) => {
                if (state.requests) setRequests(state.requests.map(mapBackendRequest))
              })
              .catch(() => {})
            setCurrentScreen("passenger-home")
          }}
        />
      ) : currentScreen === "crew-login" ? (
        <CrewLogin
          currentLanguage={currentLanguage}
          onLoginSuccess={() => {
            setIsCrewAuthenticated(true)
            const token = sessionStorage.getItem("soralink_crew_token") || undefined
            socketService.reconnect(token)
            api.getCrewRequests(true)
              .then((res) => {
                if (res.requests) setRequests(res.requests.map(mapBackendRequest))
              })
              .catch(() => {})
            try {
              sessionStorage.setItem("soralink_crew_auth", "true")
            } catch {}
            setCurrentScreen("crew-dashboard")
          }}
        />
      ) : currentScreen === "crew-dashboard" ? (
        <CrewDashboard
          currentLanguage={currentLanguage}
          requests={requests}
          activeBroadcast={activeBroadcast}
          onAcknowledgeRequest={handleAcknowledgeRequest}
          onCompleteRequest={handleCompleteRequest}
          onSendReplyToRequest={handleSendReplyToRequest}
          onStartBroadcast={handleStartBroadcast}
          onStartCustomBroadcast={handleStartCustomBroadcast}
          onEndBroadcast={handleEndBroadcast}
          onLogout={() => {
            setIsCrewAuthenticated(false)
            try {
              sessionStorage.removeItem("soralink_crew_auth")
            } catch {}
            setCurrentScreen("crew-login")
          }}
        />
      ) : (
        <PassengerHome
          currentLanguage={currentLanguage}
          activeBroadcast={activeBroadcast}
          myRequests={myRequests}
          handleCancelRequest={handleCancelRequest}
          handleCreateRequest={handleCreateRequest}
          onVoiceConfirmed={(request) => setRequests((previous) => [
            request, ...previous.filter((item) => item.id !== request.id),
          ])}
        />
      )}
    </div>
  )
}
