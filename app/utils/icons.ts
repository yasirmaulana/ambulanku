import type { Component } from "vue"
import {
  ArchiveBoxIcon,
  ArrowLeftIcon,
  ArrowRightOnRectangleIcon,
  ArrowTopRightOnSquareIcon,
  BuildingOffice2Icon,
  CalendarDaysIcon,
  CheckBadgeIcon,
  ClipboardDocumentListIcon,
  ClockIcon,
  CreditCardIcon,
  DocumentArrowUpIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  HeartIcon,
  HomeIcon,
  LifebuoyIcon,
  MapPinIcon,
  PlusIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
  TruckIcon,
  UserCircleIcon,
  UsersIcon
} from "@heroicons/vue/24/outline"

export const appIcons = {
  home: HomeIcon,
  history: ClockIcon,
  order: ClipboardDocumentListIcon,
  partner: BuildingOffice2Icon,
  account: UserCircleIcon,
  admin: Squares2X2Icon,
  onboarding: PlusIcon,
  dashboard: Squares2X2Icon,
  fleet: TruckIcon,
  booking: CalendarDaysIcon,
  hearse: ArchiveBoxIcon,
  emergency: ExclamationTriangleIcon,
  mapPin: MapPinIcon,
  login: ArrowRightOnRectangleIcon,
  external: ArrowTopRightOnSquareIcon,
  back: ArrowLeftIcon,
  shield: ShieldCheckIcon,
  document: DocumentTextIcon,
  documentUpload: DocumentArrowUpIcon,
  ambulance: TruckIcon,
  banknotes: CreditCardIcon,
  organization: UsersIcon,
  heart: HeartIcon,
  support: LifebuoyIcon,
  verified: CheckBadgeIcon
} as const satisfies Record<string, Component>

export type AppIconName = keyof typeof appIcons

export function resolveIcon(name: AppIconName): Component {
  return appIcons[name]
}
