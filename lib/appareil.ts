// Description lisible de l'appareil qui a fait une demande, à partir de son en-tête user-agent.
// Par exemple « Chrome sur Linux » ou « Safari sur iPhone ».
// L'en-tête peut être faux, il sert seulement à aider le client à reconnaître ses appareils.

// L'ordre compte, car Edge et Chrome se présentent aussi comme Safari
const navigateurs: [RegExp, string][] = [
  [/Edg\//, "Edge"],
  [/OPR\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

// L'iPhone et Android passent avant Mac et Linux, qu'ils citent aussi
const systemes: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

export function decrireAppareil(userAgent: string): string {
  const navigateur = navigateurs.find(([motif]) => motif.test(userAgent))?.[1];
  const systeme = systemes.find(([motif]) => motif.test(userAgent))?.[1];
  if (navigateur && systeme) return `${navigateur} sur ${systeme}`;
  return navigateur ?? systeme ?? "un appareil inconnu";
}
