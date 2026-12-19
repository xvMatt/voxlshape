export interface StudioTheme {
  id: string;
  name: string;
  isLight: boolean;
  // Surfaces
  bgBase: string;
  bgSurface: string;
  bgElevated: string;
  bgControl: string;
  bgHover: string;
  bgActive: string;
  // Typography colors
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnAccent: string;
  // Accents & borders
  accent: string;
  accentHover: string;
  accentSoft: string;
  borderColor: string;
  borderOpacity: number; // 0..1
  danger: string;
  // 3D Viewport
  overrideViewport: boolean;
  viewportBg: string;
  gridMajor: string;
  gridMinor: string;
  // Typography & Geometry
  fontSans: string;
  fontMono: string;
  fontScale: number; // 0.85..1.35
  letterSpacing: number; // -0.04..0.1 em
  radius: number; // 0..16 px
}
