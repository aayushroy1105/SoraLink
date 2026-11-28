/**
 * SoraLink Real-Time Socket.IO Client Service
 * Connects to the Flask-SocketIO backend on same origin (proxied to port 5000)
 */

import { io, Socket } from "socket.io-client"

type SocketEventHandler = (...args: any[]) => void

class SocketService {
  private socket: Socket | null = null
  private listeners: Map<string, Set<SocketEventHandler>> = new Map()

  connect(explicitToken?: string) {
    if (this.socket && this.socket.connected) {
      return this.socket
    }

    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }

    const isCrewRoute =
      typeof window !== "undefined" &&
      (window.location.hash.includes("crew") || window.location.pathname.includes("/crew"))

    const token =
      explicitToken ||
      (isCrewRoute
        ? sessionStorage.getItem("soralink_crew_token") || localStorage.getItem("soralink_passenger_token")
        : localStorage.getItem("soralink_passenger_token") || sessionStorage.getItem("soralink_crew_token")) ||
      undefined

    // Pure HTTP long-polling for 100% reliable Flask WSGI development server compatibility
    this.socket = io({
      path: "/socket.io",
      transports: ["polling"],
      auth: token ? { token } : undefined,
      query: token ? { token } : undefined,
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    })

    this.socket.on("connect", () => {
      console.log("[SoraLink Socket] Connected to backend", this.socket?.id)
      this.trigger("connect_status", true)
    })

    this.socket.on("disconnect", (reason) => {
      console.log("[SoraLink Socket] Disconnected:", reason)
      this.trigger("connect_status", false)
    })

    this.socket.on("connect_error", (error) => {
      console.warn("[SoraLink Socket] Connection error:", error.message)
      this.trigger("connect_status", false)
    })

    // Forward server events to registered handlers
    const SERVER_EVENTS = [
      "connection_ready",
      "state_resync_required",
      "request_created",
      "request_updated",
      "crew_reply",
      "pa_broadcast_created",
      "pa_broadcast_ended",
      "follow_up_requested",
    ]

    for (const eventName of SERVER_EVENTS) {
      this.socket.on(eventName, (data) => {
        this.trigger(eventName, data)
      })
    }

    return this.socket
  }

  reconnect(token?: string) {
    this.disconnect()
    return this.connect(token)
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }
  }

  on(event: string, handler: SocketEventHandler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set())
    }
    this.listeners.get(event)!.add(handler)

    return () => {
      this.off(event, handler)
    }
  }

  off(event: string, handler: SocketEventHandler) {
    const handlers = this.listeners.get(event)
    if (handlers) {
      handlers.delete(handler)
    }
  }

  private trigger(event: string, ...args: any[]) {
    const handlers = this.listeners.get(event)
    if (handlers) {
      handlers.forEach((h) => {
        try {
          h(...args)
        } catch (err) {
          console.error(`[SoraLink Socket] Error in handler for ${event}:`, err)
        }
      })
    }
  }

  requestResync() {
    if (this.socket && this.socket.connected) {
      this.socket.emit("request_resync", {})
    }
  }

  isConnected(): boolean {
    return !!this.socket?.connected
  }
}

export const socketService = new SocketService()
