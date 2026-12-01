import { offsetM, type LatLng } from "./geo.js";
import type { Place } from "./model.js";

/**
 * A fictional campus ("Northfield Institute of Technology") and the places
 * around it. Coordinates are plausible city positions; the names are invented.
 * Room 204 and Seminar Hall B are ~300 m apart on purpose, so a calendar entry
 * that names the wrong room produces a contradiction GPS can detect.
 */
const CAMPUS_GATE: LatLng = { lat: 18.531, lng: 73.847 };

function place(
  id: string,
  name: string,
  kind: Place["kind"],
  at: LatLng,
  radiusM: number,
  indoor: boolean,
): Place {
  return { id, name, kind, lat: at.lat, lng: at.lng, radiusM, indoor };
}

export function buildPlaces(): Place[] {
  return [
    place("home", "Home", "home", offsetM(CAMPUS_GATE, 3_800, -3_900), 40, true),
    place("metro", "Riverside Metro Station", "transit", offsetM(CAMPUS_GATE, 1_900, -1_950), 80, false),
    place("gate", "Northfield Institute — Main Gate", "campus", CAMPUS_GATE, 60, false),
    place("canteen", "Northfield Canteen", "food", offsetM(CAMPUS_GATE, 70, 45), 35, true),
    place("library", "Central Library", "building", offsetM(CAMPUS_GATE, 115, -55), 45, true),
    place("seminar_b", "Seminar Hall B, Admin Block", "room", offsetM(CAMPUS_GATE, 160, 95), 25, true),
    place("room_204", "Room 204, Academic Block A", "room", offsetM(CAMPUS_GATE, -90, 330), 15, true),
    // ~60 m from Room 204: hard to tell apart with indoor GPS (class day).
    place("lab_3", "Computer Lab 3, Academic Block A", "room", offsetM(CAMPUS_GATE, -40, 360), 15, true),
    // City places for the trip day.
    place("museum", "City Heritage Museum", "building", offsetM(CAMPUS_GATE, -2_600, 2_300), 70, true),
    place("cafe", "Riverside Cafe", "food", offsetM(CAMPUS_GATE, -2_950, 2_650), 25, true),
    place("fort", "Old Fort Gardens", "outdoor", offsetM(CAMPUS_GATE, -3_900, 4_100), 120, false),
  ];
}

export function placeById(places: Place[], id: string): Place {
  const found = places.find((p) => p.id === id);
  if (!found) throw new Error(`Unknown place id: ${id}`);
  return found;
}
