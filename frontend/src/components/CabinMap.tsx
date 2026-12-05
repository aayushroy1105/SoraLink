import { Armchair } from "lucide-react"
import { cabinRows } from "../data/cabin"
import { getIntentDisplay } from "../data/canonicalData"
import type { Language, PassengerRequest } from "../types"
import { translations } from "../utils/translations"

const seatColors = {
  neutral: "bg-surface text-ink border-line/20 hover:bg-hover",
  pending: "bg-cabin-amber-100 text-cabin-amber-900 border-cabin-amber-200",
  urgent: "bg-cabin-red-100 text-cabin-red-900 border-cabin-red-300",
}

export function CabinMap({ requests, language, selectedSeat, selectedRequests, onSelectSeat }: {
  requests: PassengerRequest[]
  language: Language
  selectedSeat: string | null
  selectedRequests: PassengerRequest[]
  onSelectSeat: (seat: string) => void
}) {
  const requestsBySeat = new Map<string, PassengerRequest[]>()
  for (const request of requests) {
    const group = requestsBySeat.get(request.seat_label)
    if (group) group.push(request)
    else requestsBySeat.set(request.seat_label, [request])
  }
  const t = translations[language]

  return (
    <section aria-labelledby="cabin-map-title" className="min-w-0 space-y-3 rounded-2xl border border-line/[0.08] bg-surface p-3 shadow-xs sm:p-4">
      <h2 id="cabin-map-title" className="flex items-center gap-2 text-sm font-bold">
        <Armchair className="size-4 text-accent" aria-hidden="true" />
        Cabin Map
      </h2>
      <ul aria-label="Seat status" className="flex flex-wrap gap-2 text-[11px] font-semibold">
        <li className={`rounded-full border px-2 py-0.5 ${seatColors.pending}`}>Pending</li>
        <li className={`rounded-full border px-2 py-0.5 ${seatColors.urgent}`}>Urgent</li>
      </ul>

      <div role="region" aria-label="Aircraft seat rows" tabIndex={0} className="max-h-80 overflow-y-auto rounded-2xl bg-page px-2 pb-3 lg:max-h-[29rem]">
        <div className="mx-auto max-w-72">
          <div className="flex h-12 items-end justify-center rounded-t-[50%] border-x border-t border-line/20 pb-2 text-[10px] font-semibold uppercase tracking-widest text-muted">
            Front
          </div>
          <div className="space-y-1 border-x border-b border-line/20 p-1.5">
            {cabinRows.map((groups) => (
              <div key={groups[0][0]} className="flex gap-3">
                {groups.map((group) => (
                  <div key={group[0]} className="flex min-w-0 flex-1 gap-1">
                    {group.map((seat) => {
                      const seatRequests = requestsBySeat.get(seat) ?? []
                      const urgent = seatRequests.some((request) => request.priority === "URGENT"
                        && (request.status === "PENDING" || request.status === "ACKNOWLEDGED"))
                      const status = urgent ? "urgent" : seatRequests.some((request) => request.status === "PENDING") ? "pending" : "neutral"
                      return (
                        <button
                          key={seat}
                          type="button"
                          aria-label={`Seat ${seat}${status === "neutral" ? "" : `, ${status}`}`}
                          aria-controls="cabin-seat-requests cabin-queue"
                          aria-pressed={selectedSeat === seat}
                          data-seat-status={status}
                          onClick={() => onSelectSeat(seat)}
                          className={`min-h-11 min-w-0 flex-1 cursor-pointer rounded-md border text-[11px] font-bold tabular-nums ${seatColors[status]} ${selectedSeat === seat ? "ring-2 ring-accent" : ""}`}
                        >
                          {seat}
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div id="cabin-seat-requests" aria-live="polite" className="space-y-2">
        {selectedSeat ? (
          <>
            <h3 className="text-xs font-bold">Seat {selectedSeat}</h3>
            {selectedRequests.length ? (
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {selectedRequests.map((request) => (
                  <li key={request.id} className="rounded-xl border border-line/10 bg-page p-2.5 text-xs">
                    <p className="font-semibold">{getIntentDisplay(request.category ?? request.intent_id, language).label}</p>
                    <p className={`mt-0.5 ${request.priority === "URGENT" ? "text-accent" : "text-muted"}`}>
                      {t.priorities[request.priority]} · {t.statuses[request.status].title}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{request.notes || "No passenger message"}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-xs text-muted">No pending requests for this seat.</p>}
          </>
        ) : <p className="text-xs text-muted">Select a seat to view its requests.</p>}
      </div>
    </section>
  )
}
