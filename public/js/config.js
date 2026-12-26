/**
 * DATI CENTRALI: l'unico posto dove cambiarli. Li usano il sito, il server e `npm run build`
 * (che da qui genera index.html, manifest e icone).
 * Le regole stanno in domain.js, i colori e i font in public/css/theme.css.
 */
export const APP = {
  name: 'Ricettario',
  description: 'Le ricette che ho fatto davvero e quelle che voglio provare.',
  lang: 'it',
  locale: 'it-IT',
};

/** I due stati di una ricetta. `path` è la pagina che li elenca. */
export const STATUS = {
  done: { label: 'L’ho fatta', title: 'Ricette', icon: 'book-open', path: '', add: 'Aggiungi una ricetta', saved: 'Ricetta salvata', empty: 'Qui trovi solo le ricette che hai fatto davvero. Aggiungi la prima.' },
  todo: { label: 'Da provare', title: 'Da provare', icon: 'bookmark', path: 'provare', add: 'Salva una ricetta da provare', saved: 'Salvata tra quelle da provare', empty: 'Hai visto una ricetta che ti ispira? Salvala qui: bastano il nome e il link.' },
};

/** Categorie. `id` finisce nel database: cambia pure `label` e `icon`, non l'`id`. */
export const CATEGORIES = [
  { id: 'antipasti', label: 'Antipasti', icon: 'egg-fried' },
  { id: 'primi', label: 'Primi', icon: 'utensils' },
  { id: 'secondi', label: 'Secondi', icon: 'drumstick' },
  { id: 'contorni', label: 'Contorni', icon: 'carrot' },
  { id: 'piatti-unici', label: 'Piatti unici', icon: 'chef-hat' },
  { id: 'zuppe', label: 'Zuppe', icon: 'soup' },
  { id: 'insalate', label: 'Insalate', icon: 'salad' },
  { id: 'pane-pizza', label: 'Pane e pizza', icon: 'pizza' },
  { id: 'salse', label: 'Salse', icon: 'droplet' },
  { id: 'dolci', label: 'Dolci', icon: 'cake-slice' },
  { id: 'colazione', label: 'Colazione', icon: 'coffee' },
  { id: 'snack', label: 'Snack', icon: 'cookie' },
  { id: 'panini', label: 'Panini', icon: 'sandwich' },
  { id: 'bevande', label: 'Bevande', icon: 'cup-soda' },
];

/** Gruppi di tag. I singoli tag si creano dall'app. */
export const TAG_KINDS = [
  { id: 'dieta', label: 'Dieta', add: 'Nuovo tag' },
  { id: 'chef', label: 'Chef', add: 'Nome dello chef' },
  { id: 'fonte', label: 'Presa da', add: 'Nuova fonte' },
  { id: 'come', label: 'Come si fa', add: 'Nuovo tag' },
  { id: 'occasione', label: 'Occasione', add: 'Nuova occasione' },
];

/**
 * Nutrienti per 100 g. Per aggiungerne uno (es. calcio) basta una riga qui:
 *   { key: 'calcium', label: 'Calcio', unit: 'mg', dec: 0, max: 5000 },
 */
export const NUTRIENTS = [
  { key: 'kcal', label: 'Energia', unit: 'kcal', dec: 0, max: 900, required: true },
  { key: 'protein', label: 'Proteine', unit: 'g', dec: 1, max: 100, required: true, macro: true },
  { key: 'carbs', label: 'Carboidrati', unit: 'g', dec: 1, max: 100, required: true, macro: true },
  { key: 'sugars', label: 'di cui zuccheri', unit: 'g', dec: 1, max: 100, parent: 'carbs' },
  { key: 'fat', label: 'Grassi', unit: 'g', dec: 1, max: 100, required: true, macro: true },
  { key: 'satfat', label: 'di cui saturi', unit: 'g', dec: 1, max: 100, parent: 'fat' },
  { key: 'fiber', label: 'Fibre', unit: 'g', dec: 1, max: 100 },
  { key: 'salt', label: 'Sale', unit: 'g', dec: 2, max: 100 },
];

export const MACROS = NUTRIENTS.filter((n) => n.macro);

/** Nomi di variante proposti nel modulo: il primo è quello predefinito. */
export const VARIANTS = ['Classica', 'Fit', 'Vegana', 'Senza glutine', 'Veloce'];

/** Significato dei voti, da 1 a 5 stelle: aiuta a votare sempre con lo stesso metro. */
export const RATINGS = ['Da non rifare', 'Così così', 'Buona', 'Molto buona', 'Da rifare sempre'];

export const DEFAULT_VARIANT = VARIANTS[0];

/** In quante parti dividere se la ricetta non lo dice. */
export const DEFAULT_PARTS = 4;

export const LIMITS = { name: 80, tag: 40, url: 2000, steps: 20000, notes: 5000, ingredients: 100, tags: 40, grams: 100000, parts: 1000 };

/** Foto: lato massimo e miniatura in pixel; `maxChars` è il totale in base64 (una riga di D1 arriva a 2 MB). */
export const PHOTO = { size: 1200, thumb: 228, maxFullChars: 900_000, maxChars: 1_400_000 };

export const MESSAGES = { login: 'Sessione scaduta. Accedi di nuovo per continuare.' };
