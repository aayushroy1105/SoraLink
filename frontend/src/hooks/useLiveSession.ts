import { useEffect, useRef, type Dispatch, type SetStateAction } from "react"
import { api } from "../services/api"
import { socketService } from "../services/socket"
import { mapBackendBroadcast, mapBackendRequest } from "../services/payloads"
import type { AppScreen, PassengerRequest, PABroadcast } from "../types"
import { playCabinChime } from "../utils/audio"
import { isCrewRoute } from "../utils/routes"

type LiveSessionState = {
  passengerSeat: string
  setPassengerSeat: Dispatch<SetStateAction<string>>
  setCurrentScreen: Dispatch<SetStateAction<AppScreen>>
  setIsCrewAuthenticated: Dispatch<SetStateAction<boolean>>
  setRequests: Dispatch<SetStateAction<PassengerRequest[]>>
  setActiveBroadcast: Dispatch<SetStateAction<PABroadcast | null>>
}

export function useLiveSession({
  passengerSeat,
  setPassengerSeat,
  setCurrentScreen,
  setIsCrewAuthenticated,
  setRequests,
  setActiveBroadcast,
}: LiveSessionState) {
  const initialPassengerSeat = useRef(passengerSeat).current

  // Socket.IO real-time connection and initial server snapshot recovery
  useEffect(() => {
    socketService.connect()

    // Query server identity & session
    api.getMe()
      .then((me) => {
        if (me.role === "passenger") {
          if (me.seat_label) {
            setPassengerSeat(me.seat_label)
            try {
              localStorage.setItem("soralink_passenger_seat", me.seat_label)
            } catch {}
          }
          if (!isCrewRoute()) {
            setCurrentScreen("passenger-home")
          }
          // Authoritative passenger request and broadcast recovery
          api.getPassengerState()
            .then((state) => {
              if (state.requests) {
                setRequests(state.requests.map(mapBackendRequest))
              }
              if (state.active_broadcasts && state.active_broadcasts.length > 0) {
                setActiveBroadcast(mapBackendBroadcast(state.active_broadcasts[0]))
              } else {
                setActiveBroadcast(null)
              }
            })
            .catch(() => {})
        } else if (me.role === "crew") {
          setIsCrewAuthenticated(true)
          try {
            sessionStorage.setItem("soralink_crew_auth", "true")
          } catch {}
          if (isCrewRoute()) {
            setCurrentScreen("crew-dashboard")
          }
          // Authoritative crew queue recovery
          api.getCrewRequests(true)
            .then((res) => {
              if (res.requests) {
                setRequests(res.requests.map(mapBackendRequest))
              }
            })
            .catch(() => {})
          api.getCrewBroadcasts()
            .then((res) => {
              if (res.broadcasts && res.broadcasts.length > 0) {
                setActiveBroadcast(mapBackendBroadcast(res.broadcasts[0]))
              }
            })
            .catch(() => {})
        }
      })
      .catch(() => {
        // Backend session not yet active, auto-connect demo seat if saved
        const savedSeat = localStorage.getItem("soralink_passenger_seat") || initialPassengerSeat
        if (savedSeat && !isCrewRoute()) {
          const demoCode = savedSeat === "18A" ? "0000" : (savedSeat === "12A" ? "DEMO-12A" : "DEMO-32D")
          api.loginPassenger(savedSeat, demoCode)
            .then((res) => {
              socketService.reconnect(res.token)
              api.getPassengerState()
                .then((state) => {
                  if (state.requests) setRequests(state.requests.map(mapBackendRequest))
                })
                .catch(() => {})
            })
            .catch(() => {})
        }
      })

    // Real-time server broadcast listeners
    const unsubReqCreated = socketService.on("request_created", (data: any) => {
      const req = data.request || data
      playCabinChime()
      setRequests((prev) => {
        const mapped = mapBackendRequest(req)
        if (prev.some((r) => r.id === mapped.id)) return prev
        const optIdx = prev.findIndex(
          (r) =>
            r.id.startsWith("req_") &&
            r.seat_label === mapped.seat_label &&
            r.intent_id === mapped.intent_id
        )
        if (optIdx !== -1) {
          const next = [...prev]
          next[optIdx] = mapped
          return next
        }
        return [mapped, ...prev]
      })
    })

    const unsubReqUpdated = socketService.on("request_updated", (data: any) => {
      setRequests((prev) => {
        const reqId = data.request_id || data.id
        const exists = prev.some((r) => r.id === reqId)
        if (exists) {
          return prev.map((r) =>
            r.id === reqId
              ? {
                  ...r,
                  status: data.status,
                  updated_at_ms: data.updated_at || Date.now(),
                }
              : r
          )
        }
        // Match optimistic request by seat
        const optIdx = prev.findIndex(
          (r) =>
            r.id.startsWith("req_") &&
            (r.seat_label === data.seat_label || !data.seat_label)
        )
        if (optIdx !== -1) {
          const next = [...prev]
          next[optIdx] = {
            ...next[optIdx],
            id: reqId,
            status: data.status,
            updated_at_ms: data.updated_at || Date.now(),
          }
          return next
        }
        return prev
      })
    })

    const unsubCrewReply = socketService.on("crew_reply", (data: any) => {
      playCabinChime()
      setRequests((prev) =>
        prev.map((r) =>
          r.id === data.request_id
            ? {
                ...r,
                crew_reply_id: data.response_id,
                crew_reply_text_en: data.labels?.en || r.crew_reply_text_en,
                crew_reply_text_ja: data.labels?.ja || r.crew_reply_text_ja,
                updated_at_ms: data.created_at || Date.now(),
              }
            : r
        )
      )
    })

    const unsubPACreated = socketService.on("pa_broadcast_created", (data: any) => {
      playCabinChime()
      setActiveBroadcast(mapBackendBroadcast(data))
    })

    const unsubPAEnded = socketService.on("pa_broadcast_ended", () => {
      setActiveBroadcast(null)
    })

    const unsubResync = socketService.on("state_resync_required", () => {
      if (isCrewRoute()) {
        api.getCrewRequests(true)
          .then((res) => {
            if (res.requests) setRequests(res.requests.map(mapBackendRequest))
          })
          .catch(() => {})
      } else {
        api.getPassengerState()
          .then((state) => {
            if (state.requests) setRequests(state.requests.map(mapBackendRequest))
            if (state.active_broadcasts) {
              setActiveBroadcast(
                state.active_broadcasts[0]
                  ? mapBackendBroadcast(state.active_broadcasts[0])
                  : null
              )
            }
          })
          .catch(() => {})
      }
    })

    return () => {
      unsubReqCreated()
      unsubReqUpdated()
      unsubCrewReply()
      unsubPACreated()
      unsubPAEnded()
      unsubResync()
    }
  }, [initialPassengerSeat, setPassengerSeat, setCurrentScreen, setIsCrewAuthenticated, setRequests, setActiveBroadcast])
}
