import type { ComponentType, CSSProperties, ReactNode, SVGProps } from 'react'
import {
  Archive, ArrowDownUp, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleAlert, CircleCheck,
  CircleX, Clock, Cloud, Columns3, Copy, Download, ExternalLink, Eye, EyeOff, File, FilePlus, FileText, Film,
  Folder, FolderOpen, FolderPlus, GalleryHorizontalEnd, HardDrive, History, House, Image, Info, LayoutGrid, List,
  LoaderCircle, Lock, Monitor, Music, PanelRight, Pin, Plus, RefreshCw, Search, Settings, SquareTerminal, Sun,
  Tag, Trash2, TriangleAlert, Undo2, X,
  PanelLeft, Keyboard, SlidersHorizontal, Pencil, AppWindow, RotateCcw, Minus, Play, CloudOff, ArrowRight,
  Replace, SkipForward, FileCode, Star, Hash, Type, Calendar, Link, Files, Ban, Redo2, Scissors,
  ClipboardPaste, FolderInput, ListOrdered, Layers, Ellipsis, BrushCleaning, Palette, Menu,
} from 'lucide-react'

/* The one icon component (Nova › Icons). Size comes from the font size,
   one of four: text-[14px] (tags), text-[16px] (icon buttons), text-[20px],
   text-[24px]. The line width comes from `.icon` in index.css, so never
   pass strokeWidth. Add an icon by mapping a name here. */

type SvgIcon = ComponentType<SVGProps<SVGSVGElement>>

/** A custom icon on Lucide's grid (24 units, round caps and joins). */
const lucideSvg = (children: ReactNode): SvgIcon => (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>{children}</svg>
)

/** Lumia's slim moon (lumia-app/src/components/Icon.tsx, Jasper's pick
 *  2026-11-21): Lucide's moon with a bigger, closer cut-out. */
const MoonSlim = lucideSvg(<path d="M20.98 12.597A9 9 0 1 1 11.403 3.02A6.773 6.773 0 1 0 20.98 12.597Z" />)

/** Eject: Lucide has none. A triangle over a bar on Lucide's grid. */
const Eject = lucideSvg(<>
  <path d="M12 5 5 14h14z" />
  <path d="M5 19h14" />
</>)

const ICONS = {
  // Top bar
  back: ChevronLeft,
  forward: ChevronRight,
  up: ChevronUp,
  refresh: RefreshCw,
  new_folder: FolderPlus,
  new_file: FilePlus,
  view_icons: LayoutGrid,
  view_list: List,
  view_columns: Columns3,
  view_gallery: GalleryHorizontalEnd,
  sort: ArrowDownUp,
  hidden_files: Eye,
  hidden_files_off: EyeOff,
  preview: PanelRight,
  search: Search,
  dark_mode: MoonSlim,
  light_mode: Sun,
  settings: Settings,
  // Sidebar
  recents: Clock,
  desktop: Monitor,
  documents: FileText,
  downloads: Download,
  movies: Film,
  music: Music,
  pictures: Image,
  home: House,
  drive: HardDrive,
  icloud: Cloud,
  trash: Trash2,
  tag: Tag,
  pin: Pin,
  recent_folder: History,
  smart_folder: Search,
  eject: Eject,
  empty_trash: BrushCleaning,
  // Files and actions
  folder: Folder,
  folder_open: FolderOpen,
  file: File,
  archive: Archive,
  terminal: SquareTerminal,
  copy: Copy,
  external: ExternalLink,
  undo: Undo2,
  lock: Lock,
  // Small parts
  chevron_right: ChevronRight,
  chevron_down: ChevronDown,
  close: X,
  plus: Plus,
  check: Check,
  spinner: LoaderCircle,
  // Toasts and messages
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  error: CircleAlert,
  error_x: CircleX,
  // Settings
  general: SlidersHorizontal,
  appearance: Palette,
  sidebar: PanelLeft,
  keyboard: Keyboard,
  advanced: Layers,
  reset: RotateCcw,
  // Dialogs, menus and previews
  rename: Pencil,
  app: AppWindow,
  minus: Minus,
  play: Play,
  cloud_off: CloudOff,
  arrow_right: ArrowRight,
  replace: Replace,
  skip: SkipForward,
  code: FileCode,
  star: Star,
  number: Hash,
  text: Type,
  date: Calendar,
  link: Link,
  duplicate: Files,
  ban: Ban,
  redo: Redo2,
  cut: Scissors,
  paste: ClipboardPaste,
  move_to: FolderInput,
  ordered: ListOrdered,
  more: Ellipsis,
  menu: Menu,
} satisfies Record<string, SvgIcon>

export type IconName = keyof typeof ICONS

type IconProps = {
  name: IconName
  className?: string
  style?: CSSProperties
  /** Names the icon for screen readers; without it the icon is decoration. */
  title?: string
}

export function Icon({ name, className = '', style, title }: IconProps) {
  const Svg: SvgIcon = ICONS[name]
  return (
    <Svg
      className={`icon inline-block w-[1em] h-[1em] shrink-0 align-middle ${className}`}
      style={style}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
    />
  )
}
