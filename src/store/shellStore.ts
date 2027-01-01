import type { SceneId } from "../ipc/events";

export type RibbonFamily = "dual" | "diagonal" | "ceramic" | "ceramic-pair" | "bloom";

export interface SceneMeta {
  id: SceneId;
  label: string;
  subtitle: string;
  family: RibbonFamily;
  mode: "dark" | "light";
  swatch: string;
  backdropCss: string;
  glowCss: string;
  ribbonFilter: string;
  thumbImg: string;
  leftImg?: string;
  rightImg?: string;
  bloomImg?: string;
  shadowCss?: string;
}

export const SCENE_PALETTES: Record<SceneId, SceneMeta> = {
  "neon-plum": {
    id: "neon-plum",
    label: "Neon Plum",
    subtitle: "Signature Dark Magenta",
    family: "dual",
    mode: "dark",
    swatch: "linear-gradient(135deg, #FF0B8A 0%, #9E18D8 100%)",
    backdropCss:
      "radial-gradient(ellipse 68% 68% at 92% 4%, #CC0088 0%, #680048 36%, #26001E 68%, #020004 100%)",
    glowCss:
      "radial-gradient(ellipse 65% 58% at 48% 58%, rgba(168, 12, 118, 0.34) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/neon-plum-right.webp",
    leftImg: "/scenes/neon-plum-left.webp",
    rightImg: "/scenes/neon-plum-right.webp",
    shadowCss: "drop-shadow(0 32px 64px rgba(4, 0, 10, 0.78))",
  },
  "iridescent-pearl": {
    id: "iridescent-pearl",
    label: "Iridescent Pearl",
    subtitle: "Pastel Prism Light",
    family: "dual",
    mode: "light",
    swatch: "linear-gradient(135deg, #5CE1E6 0%, #A78BFA 52%, #F472B6 100%)",
    backdropCss:
      "linear-gradient(112deg, #D5F2F2 0%, #E6ECFA 48%, #BFC5F7 84%, #ADB4F5 100%)",
    glowCss:
      "radial-gradient(ellipse 60% 50% at 50% 55%, rgba(255, 255, 255, 0.42) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/iridescent-pearl-right.webp",
    leftImg: "/scenes/iridescent-pearl-left.webp",
    rightImg: "/scenes/iridescent-pearl-right.webp",
    shadowCss: "drop-shadow(0 28px 50px rgba(42, 65, 128, 0.24))",
  },
  "warm-ceramic": {
    id: "warm-ceramic",
    label: "Warm Ceramic",
    subtitle: "Terracotta & Sage Sculpt",
    family: "ceramic",
    mode: "light",
    swatch: "linear-gradient(135deg, #E2855A 0%, #C89B6C 52%, #759089 100%)",
    backdropCss:
      "linear-gradient(108deg, #E8D5CB 0%, #EFE2D9 30%, #EBE7E4 56%, #CFDCE8 82%, #B8CEE0 100%)",
    glowCss:
      "radial-gradient(ellipse 56% 52% at 22% 48%, rgba(246, 226, 212, 0.45) 0%, transparent 70%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/wc-left-arch.webp",
  },
  "cobalt-wave": {
    id: "cobalt-wave",
    label: "Cobalt Wave",
    subtitle: "Electric Royal & Violet Rim",
    family: "diagonal",
    mode: "dark",
    swatch: "linear-gradient(135deg, #7484F5 0%, #3E54EA 55%, #A235E8 100%)",
    backdropCss:
      "linear-gradient(125deg, #7484F5 0%, #4E63EE 42%, #344AE2 78%, #263AD6 100%)",
    glowCss:
      "radial-gradient(ellipse 62% 54% at 48% 52%, rgba(168, 92, 255, 0.34) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/cobalt-wave-thumb.jpg",
    leftImg: "/scenes/cobalt-wave-left.webp",
    rightImg: "/scenes/cobalt-wave-right.webp",
    shadowCss: "drop-shadow(0 26px 54px rgba(16, 22, 92, 0.44))",
  },
  "teal-porcelain": {
    id: "teal-porcelain",
    label: "Teal Porcelain",
    subtitle: "Sage & Ivory Architectural",
    family: "diagonal",
    mode: "light",
    swatch: "linear-gradient(135deg, #EAE8E3 0%, #8FA9A3 55%, #5C7B76 100%)",
    backdropCss:
      "linear-gradient(135deg, #ECEAE5 0%, #DCE2DF 48%, #C6D2CF 100%)",
    glowCss:
      "radial-gradient(ellipse 60% 52% at 50% 50%, rgba(255, 255, 255, 0.50) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/teal-porcelain-thumb.jpg",
    leftImg: "/scenes/teal-porcelain-left.webp",
    rightImg: "/scenes/teal-porcelain-right.webp",
    shadowCss: "drop-shadow(0 22px 42px rgba(42, 62, 58, 0.20))",
  },
  "amethyst-ceramic": {
    id: "amethyst-ceramic",
    label: "Amethyst Ceramic",
    subtitle: "Plum, Orchid & Pearl Light",
    family: "ceramic-pair",
    mode: "light",
    swatch: "linear-gradient(135deg, #7A2384 0%, #C87CA8 55%, #EEE2EC 100%)",
    backdropCss:
      "linear-gradient(110deg, #EBDCE8 0%, #EFE4EE 46%, #EAE2EC 78%, #E0D8E8 100%)",
    glowCss:
      "radial-gradient(ellipse 58% 50% at 50% 50%, rgba(212, 160, 218, 0.34) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/amethyst-ceramic-thumb.jpg",
    leftImg: "/scenes/amethyst-ceramic-left.webp",
    rightImg: "/scenes/amethyst-ceramic-right.webp",
    shadowCss: "drop-shadow(0 22px 42px rgba(72, 24, 78, 0.22))",
  },
  "citrus-ceramic": {
    id: "citrus-ceramic",
    label: "Citrus Ceramic",
    subtitle: "Lime, Magenta & Porcelain",
    family: "ceramic-pair",
    mode: "light",
    swatch: "linear-gradient(135deg, #B5D91A 0%, #E81E63 52%, #F5EFEA 100%)",
    backdropCss:
      "linear-gradient(112deg, #F4ECE4 0%, #F5EFE8 50%, #ECE6E0 100%)",
    glowCss:
      "radial-gradient(ellipse 58% 50% at 50% 50%, rgba(255, 242, 224, 0.45) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/citrus-ceramic-thumb.jpg",
    leftImg: "/scenes/citrus-ceramic-left.webp",
    rightImg: "/scenes/citrus-ceramic-right.webp",
    shadowCss: "drop-shadow(0 22px 42px rgba(48, 36, 28, 0.20))",
  },
  "crimson-ceramic": {
    id: "crimson-ceramic",
    label: "Crimson Wood",
    subtitle: "Scarlet, Walnut & Ivory",
    family: "ceramic-pair",
    mode: "light",
    swatch: "linear-gradient(135deg, #D91408 0%, #A98672 52%, #F4EFE9 100%)",
    backdropCss:
      "linear-gradient(112deg, #F3ECE5 0%, #F4EEE8 50%, #ECE6E0 100%)",
    glowCss:
      "radial-gradient(ellipse 58% 50% at 50% 50%, rgba(246, 224, 212, 0.42) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/crimson-ceramic-thumb.jpg",
    leftImg: "/scenes/crimson-ceramic-left.webp",
    rightImg: "/scenes/crimson-ceramic-right.webp",
    shadowCss: "drop-shadow(0 22px 42px rgba(60, 22, 16, 0.22))",
  },
  "royal-violet": {
    id: "royal-violet",
    label: "Royal Violet",
    subtitle: "Glossy Orchid & Obsidian",
    family: "dual",
    mode: "dark",
    swatch: "linear-gradient(135deg, #D91A8C 0%, #6D28D9 55%, #120A18 100%)",
    backdropCss:
      "radial-gradient(ellipse 68% 68% at 88% 8%, #52144C 0%, #1B0A20 42%, #0B0910 78%, #07060B 100%)",
    glowCss:
      "radial-gradient(ellipse 62% 54% at 50% 52%, rgba(186, 36, 152, 0.28) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/royal-violet-thumb.jpg",
    leftImg: "/scenes/royal-violet-left.webp",
    rightImg: "/scenes/royal-violet-right.webp",
    shadowCss: "drop-shadow(0 30px 60px rgba(8, 0, 14, 0.78))",
  },
  "neon-acid": {
    id: "neon-acid",
    label: "Neon Acid",
    subtitle: "Lime, Hot Pink & Carbon",
    family: "dual",
    mode: "dark",
    swatch: "linear-gradient(135deg, #BBE01A 0%, #E81E78 52%, #141318 100%)",
    backdropCss:
      "radial-gradient(ellipse 68% 68% at 88% 8%, #2E2C14 0%, #16141A 44%, #0C0A10 80%, #07060A 100%)",
    glowCss:
      "radial-gradient(ellipse 60% 52% at 50% 52%, rgba(210, 42, 128, 0.22) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/neon-acid-thumb.jpg",
    leftImg: "/scenes/neon-acid-left.webp",
    rightImg: "/scenes/neon-acid-right.webp",
    shadowCss: "drop-shadow(0 30px 60px rgba(0, 0, 0, 0.80))",
  },
  "cosmic-lime": {
    id: "cosmic-lime",
    label: "Cosmic Lime",
    subtitle: "Ultraviolet, Acid & Silk",
    family: "dual",
    mode: "dark",
    swatch: "linear-gradient(135deg, #6E2CF2 0%, #A9E01E 55%, #0C0B12 100%)",
    backdropCss:
      "radial-gradient(ellipse 72% 70% at 50% 50%, #12101C 0%, #09080E 60%, #050408 100%)",
    glowCss:
      "radial-gradient(ellipse 62% 52% at 50% 52%, rgba(114, 48, 240, 0.24) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/cosmic-lime-thumb.jpg",
    leftImg: "/scenes/cosmic-lime-left.webp",
    rightImg: "/scenes/cosmic-lime-right.webp",
    shadowCss: "drop-shadow(0 30px 62px rgba(0, 0, 0, 0.82))",
  },
  "periwinkle-bloom": {
    id: "periwinkle-bloom",
    label: "Periwinkle Bloom",
    subtitle: "Matte Cobalt & Midnight",
    family: "dual",
    mode: "dark",
    swatch: "linear-gradient(135deg, #7AA2F2 0%, #2C48A8 56%, #0D043F 100%)",
    backdropCss:
      "radial-gradient(ellipse 75% 75% at 50% 52%, #130958 0%, #0E0441 58%, #090230 100%)",
    glowCss:
      "radial-gradient(ellipse 60% 52% at 50% 54%, rgba(96, 138, 245, 0.26) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/periwinkle-bloom-thumb.jpg",
    leftImg: "/scenes/periwinkle-bloom-left.webp",
    rightImg: "/scenes/periwinkle-bloom-right.webp",
    shadowCss: "drop-shadow(0 28px 58px rgba(4, 2, 28, 0.78))",
  },
  "deep-sapphire": {
    id: "deep-sapphire",
    label: "Deep Sapphire",
    subtitle: "Abyssal Blue Silk",
    family: "dual",
    mode: "dark",
    swatch: "linear-gradient(135deg, #1E64E8 0%, #0A2E7A 56%, #050C1B 100%)",
    backdropCss:
      "radial-gradient(ellipse 70% 72% at 96% 62%, #0A3868 0%, #071934 42%, #050D1E 75%, #030712 100%)",
    glowCss:
      "radial-gradient(ellipse 60% 52% at 50% 54%, rgba(20, 96, 228, 0.26) 0%, transparent 72%)",
    ribbonFilter: "none",
    thumbImg: "/scenes/deep-sapphire-thumb.jpg",
    leftImg: "/scenes/deep-sapphire-left.webp",
    rightImg: "/scenes/deep-sapphire-right.webp",
    shadowCss: "drop-shadow(0 28px 56px rgba(2, 8, 24, 0.76))",
  },
};

export const SCENE_LIST: SceneId[] = Object.keys(SCENE_PALETTES) as SceneId[];
