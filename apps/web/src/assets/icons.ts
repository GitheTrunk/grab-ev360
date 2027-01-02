// The icons of the Figma file. Take every icon from here, not from lucide-react.
// Figma uses an older Lucide. Most drawings are the same today. The ones below have the drawing of the Figma file.
import { createLucideIcon, type IconNode, type LucideIcon } from 'lucide-react';

import {
  Archive, ArrowLeft, ArrowRight, BadgeCheck, Banknote, Bus, Car, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, ClipboardCheck, Clock, Ellipsis, Eye, FileText, Gauge, Globe, History, House, Image, KeyRound, LayoutDashboard, LayoutGrid, LoaderCircle, LogOut, MapPin, MessageCircle, Mic, Navigation, PanelLeft, Pencil, PlugZap, Plus, ReceiptText, RefreshCw, Repeat, Search, SendHorizontal, Share2, ShieldCheck, Star, Upload, User, Wallet, Wifi, X,
} from 'lucide-react';

/** Not in the Figma file: the PIN pad, a repair, the rain guide and dark mode need them. */
export { CloudRain, Delete, Moon, Sun, Wrench } from 'lucide-react';

export type { LucideIcon };
export {
  Archive, ArrowLeft, ArrowRight, BadgeCheck, Banknote, Bus, Car, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, ClipboardCheck, Clock, Ellipsis, Eye, FileText, Gauge, Globe, History, House, Image, KeyRound, LayoutDashboard, LayoutGrid, LoaderCircle, LogOut, MapPin, MessageCircle, Mic, Navigation, PanelLeft, Pencil, PlugZap, Plus, ReceiptText, RefreshCw, Repeat, Search, SendHorizontal, Share2, ShieldCheck, Star, Upload, User, Wallet, Wifi, X,
};

const storeNode: IconNode = [
  ['path', { d: 'm2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7', key: '0' }],
  ['path', { d: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8', key: '1' }],
  ['path', { d: 'M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4', key: '2' }],
  ['path', { d: 'M2 7h20', key: '3' }],
  ['path', { d: 'M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7', key: '4' }],
];
export const Store = createLucideIcon('Store', storeNode);

const bellNode: IconNode = [
  ['path', { d: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', key: '0' }],
  ['path', { d: 'M10.3 21a1.94 1.94 0 0 0 3.4 0', key: '1' }],
];
export const Bell = createLucideIcon('Bell', bellNode);

const slidersHorizontalNode: IconNode = [
  ['line', { x1: '21', x2: '14', y1: '4', y2: '4', key: '0' }],
  ['line', { x1: '10', x2: '3', y1: '4', y2: '4', key: '1' }],
  ['line', { x1: '21', x2: '12', y1: '12', y2: '12', key: '2' }],
  ['line', { x1: '8', x2: '3', y1: '12', y2: '12', key: '3' }],
  ['line', { x1: '21', x2: '16', y1: '20', y2: '20', key: '4' }],
  ['line', { x1: '12', x2: '3', y1: '20', y2: '20', key: '5' }],
  ['line', { x1: '14', x2: '14', y1: '2', y2: '6', key: '6' }],
  ['line', { x1: '8', x2: '8', y1: '10', y2: '14', key: '7' }],
  ['line', { x1: '16', x2: '16', y1: '18', y2: '22', key: '8' }],
];
export const SlidersHorizontal = createLucideIcon('SlidersHorizontal', slidersHorizontalNode);

const cameraNode: IconNode = [
  ['path', { d: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z', key: '0' }],
  ['circle', { cx: '12', cy: '13', r: '3', key: '1' }],
];
export const Camera = createLucideIcon('Camera', cameraNode);

const phoneNode: IconNode = [
  ['path', { d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z', key: '0' }],
];
export const Phone = createLucideIcon('Phone', phoneNode);

const calendarNode: IconNode = [
  ['path', { d: 'M8 2v4', key: '0' }],
  ['path', { d: 'M16 2v4', key: '1' }],
  ['rect', { width: '18', height: '18', x: '3', y: '4', rx: '2', key: '2' }],
  ['path', { d: 'M3 10h18', key: '3' }],
];
export const Calendar = createLucideIcon('Calendar', calendarNode);

const zapNode: IconNode = [
  ['path', { d: 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z', key: '0' }],
];
export const Zap = createLucideIcon('Zap', zapNode);

const sparklesNode: IconNode = [
  ['path', { d: 'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z', key: '0' }],
  ['path', { d: 'M20 3v4', key: '1' }],
  ['path', { d: 'M22 5h-4', key: '2' }],
  ['path', { d: 'M4 17v2', key: '3' }],
  ['path', { d: 'M5 18H3', key: '4' }],
];
export const Sparkles = createLucideIcon('Sparkles', sparklesNode);

const batteryChargingNode: IconNode = [
  ['path', { d: 'M15 7h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-2', key: '0' }],
  ['path', { d: 'M6 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1', key: '1' }],
  ['path', { d: 'm11 7-3 5h4l-3 5', key: '2' }],
  ['line', { x1: '22', x2: '22', y1: '11', y2: '13', key: '3' }],
];
export const BatteryCharging = createLucideIcon('BatteryCharging', batteryChargingNode);

const circleHelpNode: IconNode = [
  ['circle', { cx: '12', cy: '12', r: '10', key: '0' }],
  ['path', { d: 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', key: '1' }],
  ['path', { d: 'M12 17h.01', key: '2' }],
];
export const CircleHelp = createLucideIcon('CircleHelp', circleHelpNode);

const packageNode: IconNode = [
  ['path', { d: 'M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z', key: '0' }],
  ['path', { d: 'M12 22V12', key: '1' }],
  ['path', { d: 'm3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7', key: '2' }],
  ['path', { d: 'm7.5 4.27 9 5.15', key: '3' }],
];
export const Package = createLucideIcon('Package', packageNode);

const settingsNode: IconNode = [
  ['path', { d: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z', key: '0' }],
  ['circle', { cx: '12', cy: '12', r: '3', key: '1' }],
];
export const Settings = createLucideIcon('Settings', settingsNode);

const batteryMediumNode: IconNode = [
  ['rect', { width: '16', height: '10', x: '2', y: '7', rx: '2', ry: '2', key: '0' }],
  ['line', { x1: '22', x2: '22', y1: '11', y2: '13', key: '1' }],
  ['line', { x1: '6', x2: '6', y1: '11', y2: '13', key: '2' }],
  ['line', { x1: '10', x2: '10', y1: '11', y2: '13', key: '3' }],
  ['line', { x1: '14', x2: '14', y1: '11', y2: '13', key: '4' }],
];
export const BatteryMedium = createLucideIcon('BatteryMedium', batteryMediumNode);

const circleCheckNode: IconNode = [
  ['circle', { cx: '12', cy: '12', r: '10', key: '0' }],
  ['path', { d: 'm9 12 2 2 4-4', key: '1' }],
];
export const CircleCheck = createLucideIcon('CircleCheck', circleCheckNode);

const bikeNode: IconNode = [
  ['circle', { cx: '18.5', cy: '17.5', r: '3.5', key: '0' }],
  ['circle', { cx: '5.5', cy: '17.5', r: '3.5', key: '1' }],
  ['circle', { cx: '15', cy: '5', r: '1', key: '2' }],
  ['path', { d: 'M12 17.5V14l-3-3 4-3 2 3h2', key: '3' }],
];
export const Bike = createLucideIcon('Bike', bikeNode);

const menuNode: IconNode = [
  ['line', { x1: '4', x2: '20', y1: '12', y2: '12', key: '0' }],
  ['line', { x1: '4', x2: '20', y1: '6', y2: '6', key: '1' }],
  ['line', { x1: '4', x2: '20', y1: '18', y2: '18', key: '2' }],
];
export const Menu = createLucideIcon('Menu', menuNode);

const giftNode: IconNode = [
  ['rect', { x: '3', y: '8', width: '18', height: '4', rx: '1', key: '0' }],
  ['path', { d: 'M12 8v13', key: '1' }],
  ['path', { d: 'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7', key: '2' }],
  ['path', { d: 'M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5', key: '3' }],
];
export const Gift = createLucideIcon('Gift', giftNode);

const coinsNode: IconNode = [
  ['circle', { cx: '8', cy: '8', r: '6', key: '0' }],
  ['path', { d: 'M18.09 10.37A6 6 0 1 1 10.34 18', key: '1' }],
  ['path', { d: 'M7 6h1v4', key: '2' }],
  ['path', { d: 'm16.71 13.88.7.71-2.82 2.82', key: '3' }],
];
export const Coins = createLucideIcon('Coins', coinsNode);

const usersNode: IconNode = [
  ['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', key: '0' }],
  ['circle', { cx: '9', cy: '7', r: '4', key: '1' }],
  ['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87', key: '2' }],
  ['path', { d: 'M16 3.13a4 4 0 0 1 0 7.75', key: '3' }],
];
export const Users = createLucideIcon('Users', usersNode);

const creditCardNode: IconNode = [
  ['rect', { width: '20', height: '14', x: '2', y: '5', rx: '2', key: '0' }],
  ['line', { x1: '2', x2: '22', y1: '10', y2: '10', key: '1' }],
];
export const CreditCard = createLucideIcon('CreditCard', creditCardNode);

/** By the name in Figma, after "Icon/". */
export const figmaIcons: Record<string, LucideIcon> = {
  house: House, store: Store, 'file-text': FileText, user: User, bell: Bell, search: Search, sliders: SlidersHorizontal, 'chevron-right': ChevronRight, 'chevron-left': ChevronLeft, 'chevron-down': ChevronDown, 'arrow-left': ArrowLeft, 'arrow-right': ArrowRight, check: Check, x: X, plus: Plus, camera: Camera, phone: Phone, 'map-pin': MapPin, calendar: Calendar, zap: Zap, bike: Bike, bus: Bus, car: Car, sparkles: Sparkles, 'shield-check': ShieldCheck, 'battery-charging': BatteryCharging, gauge: Gauge, clock: Clock, wallet: Wallet, 'circle-help': CircleHelp, globe: Globe, 'log-out': LogOut, dashboard: LayoutDashboard, package: Package, repeat: Repeat, key: KeyRound, 'credit-card': CreditCard, settings: Settings, 'panel-left': PanelLeft, ellipsis: Ellipsis, pencil: Pencil, eye: Eye, archive: Archive, loader: LoaderCircle, 'circle-alert': CircleAlert, 'circle-check': CircleCheck, wifi: Wifi, battery: BatteryMedium, image: Image, 'receipt-text': ReceiptText, 'message-circle': MessageCircle, coins: Coins, gift: Gift, history: History, 'clipboard-check': ClipboardCheck, banknote: Banknote, menu: Menu, share: Share2, upload: Upload, users: Users, mic: Mic, 'send-horizontal': SendHorizontal, star: Star, 'badge-check': BadgeCheck, 'plug-zap': PlugZap, 'refresh-cw': RefreshCw, 'layout-grid': LayoutGrid, navigation: Navigation,
};
