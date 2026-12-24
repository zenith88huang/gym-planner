// 外观、备份和更新偏好。主题通过 CSS 色彩角色应用于当前界面与插画。
const ATLAS_PALETTES = {
  graphite: { name: "石墨", light: ["#f4f2ee", "#fcfaf6", "#404d59"], dark: ["#141a22", "#1c2530", "#abc0d2"] },
  teal:     { name: "孔雀绿", light: ["#faf8f4", "#fffcf7", "#075548"], dark: ["#151e1b", "#202b27", "#8ed0ba"] },
  indigo:   { name: "靛蓝", light: ["#eeeff7", "#f9f9fd", "#414c8e"], dark: ["#141a2d", "#202a42", "#b1bdf6"] },
  clay:     { name: "赤陶", light: ["#f3eae2", "#fcf7f1", "#934835"], dark: ["#231a1a", "#322421", "#edb09a"] },
  olive:    { name: "橄榄绿", light: ["#edf0e3", "#f8f9ef", "#4c612c"], dark: ["#1a2118", "#252e21", "#c0d59c"] },
  slate:    { name: "蓝灰", light: ["#eaf0f4", "#f6fafb", "#335b73"], dark: ["#14202b", "#1d2d3a", "#a0cce0"] }
};


const q=new URLSearchParams(location.search)
function atlasSettings(){return {palette:q.get('p')||'teal',mode:q.get('m')||'system'}}
const atlasSystemTheme=matchMedia('(prefers-color-scheme:dark)')
function applyAppTheme() {
  const settings = atlasSettings();
  const dark = settings.mode === "dark" || (settings.mode === "system" && (!atlasSystemTheme || atlasSystemTheme.matches));
  const [background, surface, accent] = ATLAS_PALETTES[settings.palette][dark ? "dark" : "light"];
  const onAccent = dark ? "#14201e" : "#fffdf9";
  const accentRGB = accent.slice(1).match(/../g).map(pair => parseInt(pair, 16)).join(",");
  const root = document.documentElement;
  const colors = {
    "--bg": background, "--bg-2": surface, "--surface": surface, "--accent": accent, "--on-accent": onAccent,
    "--accent-soft": "rgba(" + accentRGB + ", .13)", "--accent-glow": "rgba(" + accentRGB + ", .24)",
    "--glass": surface, "--glass-strong": dark ? "#2a3641" : "#e7ebe8",
    "--glass-border": dark ? "#55636d" : "#a3afab", "--glass-hi": dark ? "#36424c" : "#ffffff",
    "--text": dark ? "#f0f4f2" : "#172322", "--text-dim": dark ? "#bdcbd0" : "#414e4e",
    "--text-faint": dark ? "#a5b6bd" : "#4e5d5b", "--danger": dark ? "#ff9990" : "#982e35",
    "--equipment-outline": dark ? "#d0e1e5" : "#263945", "--equipment-base": dark ? "#324e5d" : "#9db7bd",
    "--equipment-face": dark ? "#526e7b" : "#d6e0df", "--equipment-accent": accent, "--muscle-accent": accent
  };
  Object.entries(colors).forEach(([role, color]) => root.style.setProperty(role, color));
  root.dataset.atlasMode = dark ? "dark" : "light";
  root.style.colorScheme = dark ? "dark" : "light";
}
applyAppTheme()