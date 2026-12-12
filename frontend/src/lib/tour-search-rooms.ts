export type TourSearchRoom = { adults: number; children: number; infants: number };

export function tourSearchRoomCounts(rooms: TourSearchRoom[]) {
  return rooms.reduce((total, room) => ({
    adults: total.adults + room.adults,
    children: total.children + room.children,
    infants: total.infants + room.infants,
  }), { adults: 0, children: 0, infants: 0 });
}

export function readTourSearchRooms(encoded: string, fallback: TourSearchRoom): TourSearchRoom[] {
  try {
    const rooms: unknown = JSON.parse(encoded);
    if (Array.isArray(rooms) && rooms.length >= 1 && rooms.length <= 9 && rooms.every(room =>
      room && [room.adults, room.children, room.infants].every(Number.isInteger)
      && room.adults >= 1 && room.children >= 0 && room.infants >= 0,
    )) {
      const clean = rooms.map(({ adults, children, infants }) => ({ adults, children, infants }));
      const counts = tourSearchRoomCounts(clean);
      if (counts.adults + counts.children + counts.infants <= 20) return clean;
    }
  } catch { /* Older search URLs contain only passenger totals. */ }
  const quantity = (value: number, min: number, max: number) => Number.isSafeInteger(value) ? Math.min(max, Math.max(min, value)) : min;
  const adults = quantity(fallback.adults, 1, 20);
  const children = quantity(fallback.children, 0, 20 - adults);
  const infants = quantity(fallback.infants, 0, 20 - adults - children);
  return [{ adults, children, infants }];
}
