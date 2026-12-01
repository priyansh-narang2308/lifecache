import type { Source } from '@lifecache/engine';
import {
  AppWindowIcon,
  BellIcon,
  CalendarIcon,
  CameraIcon,
  FileTextIcon,
  MapPinIcon,
  MessageCircleIcon,
  MicIcon,
  SmartphoneIcon,
  type LucideIcon,
} from 'lucide-react-native';

/** How each evidence source looks everywhere in the app (design brief §3). */
export const SOURCES: Record<Source, { label: string; colour: string; icon: LucideIcon }> = {
  photo: { label: 'Photos', colour: '#FF7A70', icon: CameraIcon },
  screenshot: { label: 'Screenshots', colour: '#5B8CFF', icon: SmartphoneIcon },
  voice: { label: 'Voice notes', colour: '#B48CFF', icon: MicIcon },
  location: { label: 'Location', colour: '#3DD6B0', icon: MapPinIcon },
  calendar: { label: 'Calendar', colour: '#FF9F45', icon: CalendarIcon },
  message: { label: 'Messages', colour: '#4CD964', icon: MessageCircleIcon },
  usage: { label: 'App activity', colour: '#8A94A6', icon: AppWindowIcon },
  notification: { label: 'Notifications', colour: '#F472B6', icon: BellIcon },
  document: { label: 'Documents', colour: '#F2C94C', icon: FileTextIcon },
};

/** Hex colour with an alpha channel, e.g. tint('#FF7A70', 0.14). */
export function tint(hex: string, alpha: number): string {
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
}

const NOUN: Record<Source, [string, string]> = {
  photo: ['photo', 'photos'],
  screenshot: ['screenshot', 'screenshots'],
  voice: ['voice note', 'voice notes'],
  location: ['location reading', 'location readings'],
  calendar: ['calendar entry', 'calendar entries'],
  message: ['message', 'messages'],
  usage: ['app session', 'app sessions'],
  notification: ['notification', 'notifications'],
  document: ['document', 'documents'],
};

/** "1 voice note", "9 location readings". */
export function countOf(source: Source, n: number): string {
  return `${n} ${NOUN[source][n === 1 ? 0 : 1]}`;
}
