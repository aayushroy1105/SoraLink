import layout from "../../../data/catalog/cabin.json"

export const cabinRows = Array.from({ length: layout.rowCount }, (_, index) =>
  layout.seatGroups.map((group) => Array.from(group, (letter) => `${index + 1}${letter}`)),
)

export const cabinSeats = new Set(cabinRows.flat(2))
