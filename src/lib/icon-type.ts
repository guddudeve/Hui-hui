// The original lucide-svelte Icon was a legacy class component whose
// constructor type was the shared shape every icon is structurally assignable
// to. The Solid port vendors the same Lucide set as Solid components
// (@/components/icons), which already exports the equivalent shared type —
// IconComponent (Component<IconProps>, IconProps extends the SVG attributes so
// class / aria-* / size / stroke props typecheck). Use `IconComponent` anywhere
// an icon is stored in a map, record or snippet param.
export type { IconComponent } from '@/components/icons'
