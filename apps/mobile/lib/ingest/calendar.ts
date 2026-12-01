import type { Observation } from '@lifecache/engine';
// The legacy API: expo-calendar's newer object API is only a stub in Expo Go.
import {
  CalendarType,
  EntityTypes,
  EventStatus,
  getCalendarPermissionsAsync,
  getCalendarsAsync,
  getEventsAsync,
  requestCalendarPermissionsAsync,
  type Calendar,
  type Event,
} from 'expo-calendar/legacy';
import type { Adapter } from './types';

/** How far back entries are read. Each run re-reads the whole window: entries get edited and deleted. */
const WINDOW_DAYS = 30;
const DAY = 86_400_000;

const ms = (d: string | Date) => new Date(d).getTime();

/**
 * Entries that describe a plan for a stretch of time. All-day entries (holidays,
 * trips, "WFH") and birthdays say nothing about where someone was at a given hour.
 */
function isTimedPlan(event: Event, calendar: Calendar | undefined, now: number): boolean {
  if (event.allDay || event.status === EventStatus.CANCELED) return false;
  if (calendar?.type === CalendarType.BIRTHDAYS) return false;
  // Only what has already finished: a plan still to come can't be checked against anything.
  return ms(event.endDate) <= now;
}

/** One calendar entry as a "planned" observation, the shape the engine's plan matching reads. */
function toObservation(event: Event, calendar: Calendar | undefined): Observation {
  const at = ms(event.startDate);
  const title = event.title.trim() || 'Calendar event';
  return {
    // Occurrences of a repeating entry share an id; their start time tells them apart.
    id: `calendar/${event.id}@${at}`,
    source: 'calendar',
    time: { at, end: ms(event.endDate), clock: 'planned' },
    text: title,
    label: `Calendar: ${title}`,
    meta: {
      location: event.location?.trim() || undefined,
      uid: event.id,
      calendar: calendar?.title,
    },
  };
}

/** The phone's calendars: what you planned, to check against what the phone saw. */
export const calendar: Adapter = {
  kind: 'sync',
  label: 'Calendar',
  untouched: 'Your calendar itself is not changed.',

  async requestAccess() {
    return (await requestCalendarPermissionsAsync()).granted ? 'granted' : 'denied';
  },

  async hasAccess() {
    return (await getCalendarPermissionsAsync()).granted;
  },

  async index(_cursor, emit) {
    const now = Date.now();
    const from = now - WINDOW_DAYS * DAY;
    const calendars = await getCalendarsAsync(EntityTypes.EVENT);
    const byId = new Map(calendars.map((c) => [c.id, c]));
    const events = calendars.length
      ? await getEventsAsync(
          calendars.map((c) => c.id),
          new Date(from),
          new Date(now)
        )
      : [];
    const plans = events
      .filter((e) => isTimedPlan(e, byId.get(e.calendarId), now))
      .map((e) => toObservation(e, byId.get(e.calendarId)));
    // Replaces everything from the window's start, so edited and deleted entries are current.
    emit(plans, now, { done: events.length, total: events.length }, from);
  },
};
