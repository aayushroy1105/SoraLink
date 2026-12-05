import React, { useState, useEffect, useCallback } from "react"
import {
  PassengerRequest,
  RequestCategory,
  Language,
  AppScreen,
  PABroadcast,
} from "./types"
import { translations } from "./utils/translations"
import { INTENT_CATALOG, getIntentDisplay } from "./data/canonicalData"
import { Header } from "./components/Header"
import { PassengerLogin } from "./pages/PassengerLogin"
import { CrewLogin } from "./pages/CrewLogin"
import { CrewDashboard } from "./pages/CrewDashboard"
import { WifiOff } from "lucide-react"
import { playCabinChime, playSoftTap } from "./utils/audio"
import { api, clearBrowserSession } from "./services/api"
import { socketService } from "./services/socket"
import { generateMultilingualAnnouncement } from "./utils/paTranslation"
import { mapBackendBroadcast, mapBackendRequest, mergeRequestSnapshot } from "./services/payloads"
import { isCrewRoute } from "./utils/routes"
import { useLiveSession } from "./hooks/useLiveSession"
import { PassengerHome } from "./pages/PassengerHome"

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
  const [passengerSeat, setPassengerSeat] = useState("")
  const [crewRoute, setCrewRoute] = useState(isCrewRoute)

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
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(
    () => isCrewRoute() ? "crew-login" : "passenger-login",
  )

  useEffect(() => {
    const handleLocationChange = () => {
      const nextCrewRoute = isCrewRoute()
      if (nextCrewRoute === crewRoute) return
      socketService.disconnect()
      setRequests([])
      setActiveBroadcast(null)
      setPassengerSeat("")
      setRequestError("")
      setCurrentScreen(nextCrewRoute ? "crew-login" : "passenger-login")
      setCrewRoute(nextCrewRoute)
    }
    window.addEventListener("hashchange", handleLocationChange)
    window.addEventListener("popstate", handleLocationChange)
    return () => {
      window.removeEventListener("hashchange", handleLocationChange)
      window.removeEventListener("popstate", handleLocationChange)
    }
  }, [crewRoute])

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

  const [requests, setRequests] = useState<PassengerRequest[]>([])
  const [activeBroadcast, setActiveBroadcast] = useState<PABroadcast | null>(null)
  const [requestError, setRequestError] = useState("")

  useEffect(() => {
    localStorage.removeItem("soralink_canonical_requests")
    localStorage.removeItem("soralink_active_broadcast")
    localStorage.removeItem("soralink_passenger_seat")
    sessionStorage.removeItem("soralink_crew_auth")
  }, [])

  useLiveSession({
    crewRoute,
    setPassengerSeat,
    setCurrentScreen,
    setRequests,
    setActiveBroadcast,
  })

  const clearSessionView = useCallback((role: "passenger" | "crew") => {
    socketService.disconnect()
    setPassengerSeat("")
    setRequests([])
    setActiveBroadcast(null)
    setCurrentScreen(role === "crew" ? "crew-login" : "passenger-login")
  }, [])

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (!crewRoute && event.key === "soralink_passenger_token" && event.oldValue !== event.newValue) {
        clearSessionView("passenger")
      }
    }
    window.addEventListener("storage", handleStorage)
    return () => window.removeEventListener("storage", handleStorage)
  }, [crewRoute, clearSessionView])

  const handleLogout = async (role: "passenger" | "crew") => {
    setRequestError("")
    clearSessionView(role)
    try {
      await api.logout(role)
    } catch {
      setRequestError("Signed out in this browser. The cabin server could not confirm session revocation.")
    }
  }

  // Heartbeat polling for crew queue (Master Implementation Plan Section 11.4)
  useEffect(() => {
    if (currentScreen !== "crew-dashboard") return

    let active = true
    const fetchQueue = () => {
      api.getCrewRequests(true)
        .then((res) => {
          if (active && res.requests) {
            setRequests((previous) => mergeRequestSnapshot(previous, res.requests.map(mapBackendRequest)))
          }
        })
        .catch((error) => {
          if (active && error.status === 401) {
            clearBrowserSession("crew")
            clearSessionView("crew")
          }
        })
    }

    fetchQueue()
    const timer = setInterval(fetchQueue, 2500)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [currentScreen, clearSessionView])

  // Heartbeat polling for passenger requests to ensure zero state divergence after login/reconnect
  useEffect(() => {
    if (currentScreen !== "passenger-home") return

    let active = true
    const fetchPassengerQueue = () => {
      api.getPassengerState()
        .then((state) => {
          if (!active) return
          if (state.requests) {
            setRequests((prev) => {
              const serverMapped = state.requests.map(mapBackendRequest)
              const serverIds = new Set(serverMapped.map((r: any) => r.id))
              const optimistic = prev.filter((r) => r.id.startsWith("req_") && !serverIds.has(r.id))
              return [...optimistic, ...mergeRequestSnapshot(prev, serverMapped)]
            })
          }
          if (state.active_broadcasts && state.active_broadcasts.length > 0) {
            setActiveBroadcast(mapBackendBroadcast(state.active_broadcasts[0]))
          } else if (state.active_broadcasts && state.active_broadcasts.length === 0) {
            setActiveBroadcast(null)
          }
        })
        .catch((error) => {
          if (active && error.status === 401) {
            clearBrowserSession("passenger")
            clearSessionView("passenger")
          }
        })
    }

    fetchPassengerQueue()
    const timer = setInterval(fetchPassengerQueue, 2500)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [currentScreen, passengerSeat, clearSessionView])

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
      const saved = mapBackendRequest(res.request)
      setRequests((prev) => [
        prev.find((item) => item.id === saved.id && item.status === "CANCELLED")
          ?? { ...saved, attributes: data.attributes ?? saved.attributes },
        ...prev.filter((item) => item.id !== tempId && item.id !== saved.id),
      ])
    }

    try {
      await submit()
    } catch (error) {
      setRequests((prev) => prev.filter((request) => request.id !== tempId))
      setRequestError(error instanceof Error ? error.message : "Could not send the request.")
    }
  }

  const handleCancelRequest = async (id: string) => {
    const { request } = await api.cancelRequest(id)
    const cancelled = mapBackendRequest(request)
    setRequests((previous) => previous.map((item) => item.id === id ? cancelled : item))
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
  const handleSendReplyToRequest = (id: string, replyId: string) =>
    updateCrewRequest(api.acknowledgeRequest(id, replyId))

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
    <div className="min-h-dvh w-full overflow-x-clip bg-page flex flex-col relative text-ink">
      {/* 
        Header with SoraLink branding, 6-language switcher, and sound toggle.
        The passenger and crew experiences are completely separated per Section 5.
      */}
      <Header
        currentLanguage={currentLanguage}
        onLanguageChange={setCurrentLanguage}
        seatLabel={passengerSeat}
        currentScreen={currentScreen}
        onLogoutCrew={() => void handleLogout("crew")}
        onLogoutPassenger={() => void handleLogout("passenger")}
      />

      {/* Truthful Offline Banner (Displayed only when device is actually offline) */}
      {!isOnline && (
        <div
          role="status"
          className="w-full bg-control text-white px-4 py-2 text-xs flex items-center justify-center gap-2 border-b border-[#C8102E]"
        >
          <WifiOff className="w-3.5 h-3.5 text-accent shrink-0" />
          <span className="font-medium">{t.offlineNotice}</span>
        </div>
      )}

      {/* Screen Routing */}
      {requestError && (
        <p role="alert" className="px-4 py-2 text-sm text-cabin-red-800">{requestError}</p>
      )}

      {currentScreen === "passenger-login" ? (
        <PassengerLogin
          currentLanguage={currentLanguage}
          onLoginSuccess={(seat) => {
            setRequestError("")
            setPassengerSeat(seat)
            socketService.reconnect()
            setCurrentScreen("passenger-home")
          }}
        />
      ) : currentScreen === "crew-login" ? (
        <CrewLogin
          currentLanguage={currentLanguage}
          onLoginSuccess={() => {
            setRequestError("")
            socketService.reconnect()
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
          onLogout={() => void handleLogout("crew")}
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
