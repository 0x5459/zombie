/**
 * Curated 32-bit "Dark Forest Warm Fire" hue-shifted pixel art palette.
 * Inspired by Children of Morta / Core Keeper / Eastward:
 * - Calm low-contrast earthy forest floor so characters & lights pop
 * - Cool deep teal-indigo shadows shifting into warm sunlit moss & amber highlights
 */
export const PAL = {
  // Deep pine & woodland foliage (cool teal-indigo shadow -> warm golden-moss highlight)
  pine: ['#080f14', '#101f26', '#193335', '#284d44', '#3f6e52', '#64925d', '#98bd73'] as const,
  // Broadleaf oak foliage (rich forest emerald -> warm sunlit olive-gold)
  oak: ['#0c1415', '#172926', '#254234', '#3b613e', '#5d8548', '#8cab56', '#c2d175'] as const,
  // Calm woodland loam & turf
  turf: ['#0f1619', '#162123', '#1e2c2a', '#283932', '#35483b'] as const,
  // Warm packed dirt & camp earth
  dirt: ['#1c1412', '#2d201a', '#422e23', '#5c4130', '#7a5941'] as const,
  // Weathered mossy flagstones (calm muted warm slate, never harsh loud gray)
  stone: ['#141216', '#252227', '#39353a', '#524c50', '#706868', '#968b85', '#bfb3a4'] as const,
  // Rich aged timber & tree bark
  bark: ['#140d0c', '#261814', '#3e271f', '#5c3b2c', '#7d543c', '#a67653', '#cfa174'] as const,
  // Warm cabin roof shingles (deep burnt sienna -> warm terracotta gold)
  roof: ['#241111', '#451e18', '#6b3121', '#944a2c', '#bd6d3c', '#e09a5c'] as const,
  // Bonfire & Dawn amber gold
  fire: ['#691912', '#b53917', '#e87620', '#fabd42', '#fff3c2'] as const,
  // Ancient arcane violet & Soul Embers
  soul: ['#160c26', '#2f1652', '#55258a', '#8c40d4', '#c56cf0', '#f0c4ff'] as const,
  // Blood Moon & Lich King crimson
  crimson: ['#2b0810', '#69101f', '#ad1d30', '#e63e51', '#ff828e'] as const,
  // Frost ice cyan
  frost: ['#0f2133', '#1b415e', '#2d759c', '#5bcdf2', '#c8f5ff'] as const,
  // Forged steel & cold iron
  iron: ['#12161f', '#252d3d', '#414e66', '#6b7d99', '#9eb0c9', '#d8e3f2'] as const,
  // Watchman ranger cloak & gear
  cloak: ['#0e1321', '#1a243d', '#2b3c61', '#455c8a', '#748fba'] as const,
  skin: ['#6e3e33', '#a66851', '#d69779', '#f5c7aa'] as const,
  // Undead rot & glowing toxic acid
  rot: ['#141c17', '#26362a', '#3f5742', '#64805d', '#94b082'] as const,
  acid: ['#184222', '#2e8238', '#5fd94e', '#c6ff85'] as const,
} as const;
