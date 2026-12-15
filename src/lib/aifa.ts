// Ricerca farmaci su indice ridotto ricavato dagli Open Data AIFA (CC BY 4.0),
// scaricati il 15 dicembre 2026. Non è l'anagrafica completa: una riga per
// nome/principio attivo/forma/dosaggio, senza distinguere la dimensione della
// confezione. L'inserimento manuale è sempre possibile; dose e scorta vanno
// confermate su scatola o ricetta.
import index from './aifa-index.json';

export interface AifaResult {
  name: string;
  activeIngredient: string;
  form: string;
  dosage: string;
  atc: string;
  aic: string;
  leafletUrl: string;
}

export const AIFA_NOTE =
  'Indice ridotto da Open Data AIFA (CC BY 4.0), scaricato il 15 dicembre 2026: ' +
  '34.875 righe da 160.215 confezioni autorizzate, una per nome, principio attivo, ' +
  'forma e dosaggio. Non è l’anagrafica completa e non distingue la dimensione della ' +
  'confezione: controlla dose e scorta su scatola o ricetta. Puoi sempre scrivere a mano.';

interface RawIndex {
  nomi: string[]; principi: string[]; forme: string[]; dosaggi: string[];
  atc: string[]; righe: [number, number, number, number, number, string, string][];
}
const raw = index as unknown as RawIndex;

function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, ' ').replace(/\s+/g, ' ').trim();
}

let entries: (AifaResult & { hay: string; nName: string })[] | null = null;
function build() {
  if (entries) return entries;
  entries = raw.righe.map((r) => {
    const e: AifaResult = {
      name: raw.nomi[r[0]] ?? '', activeIngredient: raw.principi[r[1]] ?? '',
      form: raw.forme[r[2]] ?? '', dosage: raw.dosaggi[r[3]] ?? '',
      atc: raw.atc[r[4]] ?? '', aic: String(r[5] ?? ''),
      leafletUrl: r[6] && r[5]
        ? `https://api.aifa.gov.it/aifa-bdf-eif-be/1.0.0/organizzazione/${r[6]}/farmaci/${parseInt(String(r[5]).slice(0, 6), 10)}/stampati?ts=FI`
        : '',
    };
    return { ...e, nName: norm(e.name), hay: norm(`${e.name} ${e.activeIngredient} ${e.form} ${e.dosage} ${e.atc}`) };
  });
  return entries;
}

export function searchAifa(query: string, limit = 30): AifaResult[] {
  const q = norm(query);
  if (q.length < 3) return [];
  const tokens = q.split(' ');
  const scored: { e: AifaResult; score: number }[] = [];
  for (const e of build()) {
    if (!tokens.every((t) => e.hay.includes(t))) continue;
    let score = 0;
    if (e.nName.startsWith(tokens[0])) score += 3;
    if (e.nName.includes(q)) score += 2;
    scored.push({ e, score });
    if (scored.length > 4000) break;
  }
  scored.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
  return scored.slice(0, limit).map(({ e }) => ({
    name: e.name, activeIngredient: e.activeIngredient, form: e.form,
    dosage: e.dosage, atc: e.atc, aic: e.aic, leafletUrl: e.leafletUrl,
  }));
}
