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

/** I due stati di una ricetta, ricavati dal diario: è fatta se l'hai cucinata almeno una volta. `path` è la pagina che li elenca. */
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
  // fromSteps: si assegna al singolo passaggio del procedimento e la ricetta lo eredita da lì.
  { id: 'cottura', label: 'Cottura e riposo', add: 'Nuovo metodo', fromSteps: true },
  { id: 'chef', label: 'Chef', add: 'Nome dello chef' },
  { id: 'fonte', label: 'Presa da', add: 'Nuova fonte' },
  { id: 'come', label: 'Come si fa', add: 'Nuovo tag' },
  { id: 'occasione', label: 'Occasione', add: 'Nuova occasione' },
];

/**
 * Nutrienti per 100 g. Per aggiungerne uno (es. calcio) basta una riga qui. `off` è il nome in Open Food Facts,
 * dove tutto è in grammi (`offScale: 1000` per averlo in mg):
 *   { key: 'calcium', label: 'Calcio', unit: 'mg', dec: 0, max: 5000, off: 'calcium_100g', offScale: 1000 },
 */
export const NUTRIENTS = [
  { key: 'kcal', label: 'Energia', unit: 'kcal', dec: 0, max: 900, required: true, off: 'energy-kcal_100g' },
  { key: 'protein', label: 'Proteine', unit: 'g', dec: 1, max: 100, required: true, macro: true, off: 'proteins_100g' },
  { key: 'carbs', label: 'Carboidrati', unit: 'g', dec: 1, max: 100, required: true, macro: true, off: 'carbohydrates_100g' },
  { key: 'sugars', label: 'di cui zuccheri', unit: 'g', dec: 1, max: 100, parent: 'carbs', off: 'sugars_100g' },
  { key: 'fat', label: 'Grassi', unit: 'g', dec: 1, max: 100, required: true, macro: true, off: 'fat_100g' },
  { key: 'satfat', label: 'di cui saturi', unit: 'g', dec: 1, max: 100, parent: 'fat', off: 'saturated-fat_100g' },
  { key: 'fiber', label: 'Fibre', unit: 'g', dec: 1, max: 100, off: 'fiber_100g' },
  { key: 'salt', label: 'Sale', unit: 'g', dec: 2, max: 100, off: 'salt_100g' },
];

export const MACROS = NUTRIENTS.filter((n) => n.macro);

/** Nomi di variante di partenza: il primo è quello predefinito. Quelli che scrivi tu si aggiungono da soli ai suggerimenti. */
export const VARIANTS = ['Classica', 'Fit', 'Vegana', 'Senza glutine', 'Veloce'];

/** Significato dei voti, da 1 a 5 stelle: aiuta a votare sempre con lo stesso metro. */
export const RATINGS = ['Da non rifare', 'Così così', 'Buona', 'Molto buona', 'Da rifare sempre'];
/** Di quanto sale il voto: 0.5 = anche i mezzi voti, 1 = solo interi. */
export const RATING_STEP = 0.5;

export const DEFAULT_VARIANT = VARIANTS[0];

/** Nomi suggeriti per le parti di una ricetta. */
export const PART_NAMES = ['Impasto', 'Biscotto', 'Crema', 'Bagna', 'Ripieno', 'Farcitura', 'Salsa', 'Condimento', 'Glassa', 'Copertura', 'Montaggio'];

/** In quante parti dividere se la ricetta non dice per quante persone è. */
export const DEFAULT_PARTS = 4;

export const LIMITS = { name: 80, tag: 40, url: 2000, step: 4000, steps: 100, temp: 500, minutes: 20000, notes: 5000, diary: 1000, ingredients: 100, tags: 40, sections: 12, grams: 100000, parts: 1000 };

/** Timer in cucina: oltre `max` minuti non ha senso tenere lo schermo acceso. `ring`: secondi di suono, `more`: minuti del tasto "altri". */
export const TIMER = { max: 180, ring: 60, more: 5 };

/** Foto: lato massimo e miniatura in pixel; `maxChars` è il totale in base64 (una riga di D1 arriva a 2 MB). */
export const PHOTO = { size: 1200, thumb: 228, maxFullChars: 900_000, maxChars: 1_400_000 };

/** Ingredienti che non si comprano: non finiscono nella lista della spesa. */
export const NOT_SHOPPED = ['Acqua'];

/** Fonte dei dati online, da citare per licenza. */
export const CATALOG = { name: 'Open Food Facts', url: 'https://it.openfoodfacts.org' };

export const MESSAGES = { login: 'Sessione scaduta. Accedi di nuovo per continuare.' };
