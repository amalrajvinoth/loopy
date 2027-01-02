// What the shared script gives every page: window.Loopy. Plain JavaScript in src/ is checked against this
// file by TypeScript (checkJs; tools/build/tsconfig.json), so a wrong call to Loopy.* fails in seconds instead
// of in the play test. This file is never served and never built; it is only for the check and for anyone
// (or any coding agent) who wants to see the whole API on one page.
//
// How to read it: `?` means the part is only there after its block in src/loopy.js ran, or after Loopy.load()
// fetched the lazy part (loopy-backup.js, loopy-sync.js, ...). Pages call the parts in document order, so
// the check does not insist on null checks (strictNullChecks is off). Add a member here when you add one
// to Loopy, in the same pull request. Keep every type honest: `any` only where the real shape varies.

type Lang = "en" | "de";
type Strings = { [key: string]: string };
type Detail = { [key: string]: any };

/** A problem a game makes with Loopy.fresh / Loopy.retry.fresh: `key` names the question so it does not repeat. */
interface Problem {
  key: string;
  /** A problem with several questions: the box ids. Each box's key is `key` with its last ":" part swapped for the id. */
  blanks?: string[];
  [field: string]: any;
}

interface LoopyStore {
  /** The current child's value under `k` (a plain "game.setting" key, prefixed per child inside). */
  get(k: string): string | null;
  set(k: string, v: string): void;
  remove(k: string): void;
  /** Runs `fn(text)` when another window of loopy saves this child's key `k`. */
  watch(k: string, fn: (text: string) => void): void;
  /** Ends saving until the page reloads. */
  stop(): void;
  /** The keys whose last save did not fit (a full storage), each 1. */
  full: Record<string, number>;
}

interface LoopyKid {
  id: any;
  name: string;
  pic: string;
  age?: number;
  [field: string]: any;
}

interface LoopyKids {
  PICS: string[];
  MAX: number;
  cleanName(name: any): string;
  /** True when no child was ever saved on this device (the first visit). */
  fresh: boolean;
  list(): LoopyKid[];
  current(): LoopyKid;
  label(k: LoopyKid): string;
  use(id: any): void;
  pick(id: any): void;
  key(id: any, k: string): string;
  /** A new child; gives the new id. */
  create(name: string, pic?: string): any;
  add(name: string, pic?: string, age?: number): void;
  /** A child's age in years (3 to 16), whoever is playing. */
  ageOf(id: any): number;
  /** Renames a child, changes the picture and, when age is given and changed, the age. */
  edit(id: any, name: string, pic?: string, age?: number): void;
  remove(id: any): void;
  /** Set while a pupil is in with class codes: the saved "loopy.class". They are then the only child. */
  pupil?: LoopyPupil;
  [member: string]: any;
}

/** "loopy.class", the pupil on this device. i: class tag + pupil id, w: write key, k: lock key, n: place, j: a mark for this join, out: 1 saving to leave, 2 leaving even unsaved. */
interface LoopyPupil { v: 1; i: string; w: string; k: string; n: number; pic: string; en: string; de: string; j: string; out: 0 | 1 | 2; }

/** Class codes, the pupil's side (loopy-class.js). "why" words: see the top of that file. */
interface LoopyClasses {
  CC: number;
  OWN: number;
  clean(code: string, length: number): string;
  join(classCode: string, ownCode: string): Promise<{ ok?: boolean; why?: string; name?: string; because?: string; wait?: number }>;
  info(): { name: string; pic: string; cls: string; out: number } | null;
  state(): { state: string; time: number };
  listen(f: (state: { state: string; time: number }) => void): void;
  save(): Promise<string>;
  done(anyway?: boolean): Promise<{ ok?: boolean; why?: string; name?: string }>;
  finish(): Promise<{ ok?: boolean; forced?: boolean; why?: string; name?: string; pic?: string }>;
  stay(): Promise<void>;
  /** What a why word (or "saved" with a time) says to the pupil from info(). */
  words(why: string, info: { name: string; cls: string }, time?: number): string;
  /** The crypto and server calls the teacher's part shares. */
  kit: LoopyClassKit;
}

interface LoopyClassKit {
  bits(secret: string, salt: string, rounds: number): Promise<{ i: string; w: string; k: string }>;
  derive(cc: string, own: string): Promise<{ i: string; w: string; k: string }>;
  /** me: { i: the extra data, k: the lock key }. */
  lock(me: { i: string; k: string }, text: string): Promise<string>;
  unlock(me: { i: string; k: string }, body: string): Promise<string>;
  send(method: string, path: string, body?: any): Promise<{ n: number; j?: any }>;
  hash(text: string): Promise<string>;
  letters(n: number): string;
  ANIMALS: string[][];
  /** A pupil is in: a teacher's classes that were not remembered leave this tab. */
  shut(): void;
}

/** ok, or why not (loopy-teacher.js lists the words). */
type LoopyTeacherResult = Promise<{ ok?: boolean; why?: string; field?: string; deleted?: boolean; [member: string]: any }>;
type LoopyTeacherProgress = (p: { n?: number; of?: number; wait?: number }) => void;

/** Class codes, the teacher's side (loopy-teacher.js). */
interface LoopyTeacher {
  MAX: number;
  NAME: number;
  PLACES: number;
  dates(): { min: string; max: string; value: string };
  list(): { id: string; name: string; d: number; last: string; remembered: boolean; pending: boolean; kept: boolean; open: boolean }[];
  probe(key: string, progress?: LoopyTeacherProgress): LoopyTeacherResult;
  make(o: { name?: string; age?: number; places?: number; last?: string; key?: string; remember?: boolean; id?: string }, progress?: LoopyTeacherProgress): LoopyTeacherResult;
  open(code: string, o?: { remember?: boolean; progress?: LoopyTeacherProgress }): LoopyTeacherResult;
  /** look: only to show the teacher code, so a done note is kept for the overview. */
  load(id: string, progress?: LoopyTeacherProgress, look?: boolean): LoopyTeacherResult;
  /** g: the place's g on screen. Emptied meanwhile, nothing is sent: the card would be the next child's. */
  newCode(id: string, n: number, progress?: LoopyTeacherProgress, g?: number): LoopyTeacherResult;
  /** A child left: place n gets a new card, no stars and no name. g: the place's g on screen; emptied meanwhile, nothing is sent. */
  empty(id: string, n: number, g: number, progress?: LoopyTeacherProgress): LoopyTeacherResult;
  setEnd(id: string, last: string, progress?: LoopyTeacherProgress): LoopyTeacherResult;
  remove(id: string, progress?: LoopyTeacherProgress): LoopyTeacherResult;
  close(): void;
  stop(): void;
  seen(id: string): void;
  setName(id: string, n: number, name: string): { ok?: boolean; why?: string };
  remember(id: string, yes: boolean): LoopyTeacherResult;
  forget(id: string): LoopyTeacherResult;
}

interface LoopyKinds {
  weeks(): string[][];
  totals(log: any, days: string[], game?: string): { r: number; w: number; n: number };
  name(kind: string): string;
  missed(log: any, days: string[]): { k: string; n: number; games: Record<string, number> }[];
  weak(log: any, weeks?: string[][]): { k: string; n: number; games: Record<string, number>; last: boolean; c: any }[];
}

interface LoopyRewards {
  BADGES: any[];
  STAR_PATH: string;
  /** { stars, best: {game: streak}, played, brave, ... } as saved for the child. */
  get(): any;
  clean(raw: any): any;
  /** Two copies of a child's rewards made one: stars add up device by device, nothing is counted twice. Rewards may carry m ({first 10 hex of a merged family id: stars taken off}) so a family merge never counts a child twice. */
  join(mine: any, got: any): any;
  last(): any;
  badgeFor(stars: number): any;
  nextBadge(stars: number): any;
  /** Star level (1 + star badges earned) and how far to the next badge, 0 to 1. */
  level(stars: number): { n: number; p: number };
  confetti(amount?: number): void;
  /** The big cheer card: a title, a line under it, big or small, and its buttons [{label, fn}]. */
  celebrate(title: string, text?: string, big?: boolean, buttons?: { label: string; fn?: () => void }[], calm?: boolean): void;
  extra(): any;
  bestStreak(): number;
  played(): any;
  /** A wrong answer: no star, the streak ends. `detail` is the game's rebuild note for Try again. */
  wrong(game: string, detail?: Detail): void;
  /** A right answer: one star, the streak grows, badges and the day may follow. */
  correct(game: string, streak?: number, harder?: any, kind?: string): void;
  [member: string]: any;
}

interface LoopyLevels {
  /** The game's ladder: one name per level (a string key for Loopy.t or a function), get() the level the saved
   *  settings mean, set(i) saves level i, base() the level the age picker starts at. */
  init(opts: { names: (string | (() => string))[]; get: () => number; set: (i: number) => void; base?: () => number; /** start a new question at the level just picked by hand (the Settings stepper); a game whose set() already does is left out. */ fresh?: () => void; /** true: no buttons on a level-up (a toast), no "a bit easier" offer (Little games). */ quiet?: boolean; [option: string]: any }): any;
  render(): void;
  /** Starts a new question at this level, in a game that gave init a fresh. */
  fresh(): void;
  harder(game?: string): any;
  up(game: string): void;
  seen(game?: string): any;
  ripe(game: string): any;
  get(): any;
  stuck(game: string): any;
  offer(kind: string): void;
  [member: string]: any;
}

interface LoopyDaily {
  BADGES: any[];
  clean(raw: any): any;
  get(): { [field: string]: any };
  /** Only Today's 10 calls this: a finished round is the one thing that counts a day. */
  finish(): void;
  [member: string]: any;
}

interface LoopyLog {
  MAX_WRONG: number;
  clean(raw: any): any;
  get(): { days: { [day: string]: { [game: string]: any } }; [field: string]: any };
  add(game: string, ok: boolean, detail?: Detail): void;
  clear(): void;
  /** from: another cleaned log in place of this child's. */
  byKind(days: any, game?: string, from?: any): any;
  kind(op: string, a: number, b: number): string;
  timeKind(m: number): string;
  practise(): any;
  hint?: any;
  [member: string]: any;
}

interface LoopyRetry {
  DAYS: number;
  list(): any[];
  game(): string | null;
  /** The game's next problem: a pending mistake first, then a fresh one from `make` (see Loopy.fresh). */
  fresh(game: string, recent: any[], make: () => Problem, rebuild?: (note: Detail) => Problem | null, keep?: number): Problem;
  opened(): boolean;
  hand(game: string, note: Detail): void;
  fixed(game: string): void;
  missed(game: string, detail: Detail): void;
  /** The rebuild note of the miss just made, or "" (the Again button). */
  miss?: any;
  /** The rebuild function the game last gave fresh. */
  how?: (note: any) => Problem | null;
  [member: string]: any;
}

/** The Again button (loopy-again.js, loaded at the first miss): the same question once more. */
interface LoopyAgain {
  look(): void;
  take(): Problem | null;
  end(): boolean;
  /** Whether Show me has pictures for this game's rebuild note. */
  has(game: string, note: string): boolean;
}

/** Show me (loopy-show.js, loaded at the first tap): the way to the answer in pictures. */
interface LoopyShow {
  steps(game: string, note: string, look?: string): any[];
  title(game: string, note: string): string;
  open(o: { game: string; note: string; from: HTMLElement; done: (keyboard: boolean) => void }): void;
  close(focus?: boolean): void;
}

interface LoopyRecent {
  KEEP: number;
  clean(raw: any): any;
  get(game: string): number[];
  add(game: string, ok: boolean): void;
  clear(game: string): void;
  [member: string]: any;
}

interface LoopySpeech {
  /** Read aloud is on. */
  on(): boolean;
  /** The Read aloud pill: host gets the button, text() is read on a tap, lang() the voice's language. */
  question(o: { host: HTMLElement; text: () => string; lang?: () => string; inline?: boolean; [option: string]: any }): void;
  toggle(o?: any): void;
  read(): void;
  /** Says text now with the voice for loopy's language (does nothing when the device has no voice). Call it from a tap. */
  say(text: string): void;
  /** The voice say() would use for "en" or "de" (never a novelty or robot voice when a real one exists), or null. */
  voice(lang: string): SpeechSynthesisVoice | null;
  /** Stops a voice that is talking or waiting; a quiet voice is left alone. */
  stop(): void;
  /** True when the voice say() would use stays on the device (localService). */
  local(): boolean;
  [member: string]: any;
}

/** Little mode (ages 3 to 5). The first part is in loopy.js; ui, build and gate come with loopy-little.js (Loopy.load("little"), or a script tag in a Little game). */
interface LoopyLittle {
  KEY: string;
  /** Little mode is on for the child playing: age 5 or less, and "on" saved (or nothing saved and age 4 or less). */
  on(): boolean;
  /** The saved choice, "on" or "off", or null (by age). */
  saved(): "on" | "off" | null;
  /** True while a grown-up has the grown-up view open (about ten minutes, this tab). */
  grown(): boolean;
  /** Milliseconds left of the grown-up view (0 when it is not open). */
  left(): number;
  /** True on the home page. */
  isHome: boolean;
  /** Saves "on" or "off" for the child playing; the home page reloads when its look changes. */
  set(v: "on" | "off"): void;
  /** Loads little.css and resolves when it is in. */
  ready?: Promise<void>;
  /** The home page calls it: builds the Little home from the games list. pic(g) is the picture (svg text), name(g) the title. */
  build?(o: { games: any[]; pic(g: any): string; name(g: any): string }): Promise<void>;
  /** The grown-up gate: hold the ring 3 seconds, then onOpen() runs. */
  gate?(onOpen?: () => void): void;
  /** The grown-up view: the normal home with Settings open. */
  openGrown?(): void;
  ui?: LoopyLittleUi;
  /** Break time (Little pages only). limit(): the saved minutes, 10, 15 or 20 (0 = off). used(): seconds of active play today. onBreak(): the limit is reached.
   *  reset(): a new stretch of play (the grown-up's "Back to Little home" calls it only while on a break). */
  rest?: { limit(): number; used(): number; onBreak(): boolean; reset(): void; more(): void };
}

interface LoopyLittleUi {
  /** A big pulsing speaker button in host. The first tap lets the page speak and reads textFn(). read() reads it again
   *  by itself (after the first tap, and only while the sound is on); say(text) reads other text the same way. */
  speaker(host: HTMLElement, textFn: () => string): { btn: HTMLButtonElement; read(): void; say(text: string): void; willRead(): boolean };
  /** n dots in host; set(k) fills the first k. */
  dots(host: HTMLElement, n: number): { box: HTMLElement; set(k: number): void };
  /** A happy burst for a right answer. text, if given, is read when the voice is on. */
  cheer(text?: string): void;
  /** Fades a wrong answer (never red). soft(btn, true) puts it back. */
  soft(btn: HTMLElement, off?: boolean): void;
  /** True when this device has no voice (the page works with pictures only). */
  noVoice(): boolean;
  /** Runs fn now and each time the browser's voices change (it loads them a moment after the page). */
  watchVoice(fn: () => void): void;
}

interface LoopySound {
  play(name: string): void;
  /** Runs fn when no tone is playing (after the last one has ended and the sound chip sleeps); at once when none is. */
  quiet(fn: () => void): void;
  isOn(): boolean;
}

interface LoopyKeep {
  db: boolean;
  persisted: boolean;
  done: boolean;
  soon(): void;
  [member: string]: any;
}

interface LoopyBackup {
  /** light: true or 1 leaves out old history for a shorter code, 2 leaves out more (the QR code). */
  exportCode(only?: any, light?: boolean | 1 | 2, bare?: boolean): any;
  importCode(code: string, opts?: any): any;
  /** withStars: [{ n, s }] with each child's stars instead of names. */
  peek(code: string, withStars?: boolean): any;
  /** Family merge: bring the children of another family's copy in (a child in both keeps the bigger stars). key: the merged family id, first 10 hex. A promise of true, "full" or false. */
  mergeCode?(code: string, key: string): any;
  fitsCode?(code: string): Promise<boolean>;
  movedTo?(code: string): any;
  markMoved?(code: string, to: string): any;
  joinKids?(from: number, to: number): any;
  reconcile?(opts?: { sync?: boolean }): any;
  apart?(a: number, b: number): any;
  undo?(): any;
  link(code: string): string;
  /** Class codes: the pupil's copy as a code (max: the longest it may be), and reading one. may() true writes it in. */
  pupilOut?(info: any, max?: number): Promise<string>;
  pupilPrints?(): Record<string, number>;
  /** For the teacher's page, without touching storage: a new place's copy, and a look into one. */
  pupilNew?(info: any, age: number): Promise<string>;
  pupilLook?(text: string): Promise<{ c: any; stars: number; log: any } | null>;
  pupilIn?(text: string, may?: () => boolean, base?: (Record<string, number> | null)[]): Promise<{ c?: any; stars?: number; same?: boolean; f?: Record<string, number>; full?: boolean; old?: boolean } | null>;
  /** The QR code of `text` as { n: modules per side, path: an SVG path, v: version }, or null when it does not fit. */
  qr?(text: string, maxVersion?: number): any;
  MAX_CODE: number;
  [member: string]: any;
}

interface LoopySync {
  state(): any;
  listen(f: (state: any) => void): void;
  clean(raw: any): any;
  create(): Promise<any>;
  join(code: string): Promise<any>;
  /** Merge another family into this one (issue #536). A promise of "bad", "same", "none", "offline", "moved" or "ask" (the box that asks is open). */
  merge(code: string): Promise<string>;
  off(forget?: boolean): Promise<any>;
  now(): Promise<any>;
  settings(box: HTMLElement): void;
  panel(box: HTMLElement, mode: "create" | "join"): void;
  share(): void;
  touch(box: HTMLElement): void;
  /** The tick, the Google button and a line. back: true returns to the game on screen; tick: a checkbox the page has already. null when no way to sign in is on. */
  signinPart(o?: { back?: boolean; tick?: HTMLInputElement; why?: "report" | "save" }): HTMLElement | null;
  /** The signed-in grown-up of this device ({ m: email, s: session }), or null. */
  account(): { m: string; s: string } | null;
  /** The sync server said 401 for session s: this device forgets it. */
  forget(s: string): void;
  /** The nudge of loopykids.de (loopy.js calls it when one is due): soft, the "Save my stars" strip (none with Family sync on); hard, the sign-in card. Nothing returned. */
  gate(mode: "soft" | "hard"): void;
  /** "Save my stars" (issue #512): opens the sheet. back: a game folder to come back to after Google, or "". */
  save(back?: string): void;
  [member: string]: any;
}

/** Loopy.worksheet(options) builds the printable sheet; Loopy.worksheet.state is where loopy-sheet.js reads it. */
type LoopyWorksheet = ((o: { [option: string]: any }) => any) & { state?: any };

/** What the progress page hands to Loopy.handout: the numbers and names it has already worked out. */
interface LoopyHandoutPage {
  totals(days: string[], game?: string): { r: number; w: number; n: number };
  pct(c: { r: number; n: number }): number;
  thisWeek: string[];
  lastWeek: string[];
  GAMES: { id: string; name: string; path: string }[];
  gameOf(id: string): { id: string; path: string };
  nameOf(id: string): string;
  kindName(kind: string): string;
  weakSpots(): any[];
  sheetSpots(): any[];
  log(): { days: { [day: string]: any } };
}

interface Loopy {
  // Languages
  /** "en" or "de" */
  lang: string;
  addStrings(d: { en?: Strings; de?: Strings }): void;
  /** The text for `key` in loopy's language, with `{name}` parts filled from `vars`. Unknown keys come back as they are. */
  t(key: string, vars?: { [name: string]: any }): string;
  /** A number the way the language writes it (1,000 or 1.000). */
  num(n: number): string;
  /** The sign for "add", "sub", "mul" or "div" as the school writes it: × and ÷ in English, · and : in German. */
  sign(op: string): string;
  /** A saved sum (a mistake on the Try again card, kept with × and ÷) rewritten in this language's signs. */
  signs(text: any): any;
  /** Writes a sum into el with each sign in a span.op (span.op.dot for the German ·), so the card can colour it. */
  sum(el: HTMLElement, text: string): HTMLElement;
  setLang(l: string): void;

  // Small helpers
  /** A new element: Loopy.el("button", "kid-btn", "Dio"). cls and text may be left out. */
  el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K];
  el(tag: string, cls?: string, text?: string): HTMLElement;
  /** `n` as a whole number from 0 to `max`, or 0 for anything else (for values read from storage). */
  whole(n: any, max: number): number;
  GAMES: string[];
  /** The next problem that is not in `recent` (the last `keep`, default 10): `make` is called until it finds one. */
  fresh(recent: any[], make: () => Problem, keep?: number): Problem;
  dayKey(daysAgo?: number): string;
  /** Where loopy.js was loaded from, with a trailing slash. Pages load their parts from here. */
  root: string;
  /** Fetch a lazy part once: Loopy.load("backup") gives loopy-backup.js. */
  load(name: string): Promise<void>;
  /** The real loopy logo as inline SVG, for every print and the back button. */
  logo(cls?: string, ids?: string): string;
  /** The Next button shows only after an answer; call it on every answer and on every new question. */
  nextButton(btn: HTMLElement | null, answered: boolean): void;
  syncHost: string;
  syncPage?: string;

  // The child playing and what is saved
  store: LoopyStore;
  kids: LoopyKids;
  keep?: LoopyKeep;
  last: { get(): string | null; clean(raw: any): string | null; [member: string]: any };
  /** The age from the birth date loopy assumes when nothing is set (August 2018). */
  defaultAge(): number;
  getAge(): number;
  /** "Age 8", and "Age 16+" for 16, the top step (16 and older). */
  ageText(n: number): string;
  setAge(n: number): void;

  // Sound, speech, stars and levels
  sound: LoopySound;
  speech: LoopySpeech;
  little: LoopyLittle;
  rewards: LoopyRewards;
  levels: LoopyLevels;
  daily: LoopyDaily;
  log: LoopyLog;
  retry: LoopyRetry;
  again?: LoopyAgain;
  show?: LoopyShow;
  recent: LoopyRecent;
  hint: { done(): void; fresh(): boolean; hide?(): void; [member: string]: any };
  worksheet: LoopyWorksheet;

  // Lazy parts (after Loopy.load)
  backup: LoopyBackup;
  /** The Report a problem box (loopy-report.js). resume() opens it again at step 2 after Google (true), or does nothing (false). */
  report?: { open(o?: any): void; snap(node?: any, width?: number, height?: number, paper?: boolean): any; resume(): boolean };
  sheet?: { fill(o?: any): void };
  install?: { open(o?: any): void };
  sync?: LoopySync;
  classes?: LoopyClasses;
  /** The answer log in words (loopy-kinds.js): the grown-ups' page and the teacher's part. */
  kinds?: LoopyKinds;
  /** Class codes, the teacher's side (loopy-teacher.js). */
  teacher?: LoopyTeacher;
  hello?: { read(): any; start(o?: any): void };
  /** The add and change box for a child and the "Who is playing?" sheet (loopy-kids.js, loaded at the first tap). */
  kidsUi?: { open(id: number | null): void; switcher(): void };
  /** The weekly card and the practice sheet on the grown-ups' page (loopy-handout.js, loaded at the first tap). */
  handout?(page: LoopyHandoutPage): { open(): void; print(): void; sheet(tapped: number): void };
  levelsTable?: any;
  /** { at, of, base, name }: the level a child of `age` starts `game` on (loopy-levels.js). */
  levelOf?(game: string, age: number): any;
}

interface Window {
  Loopy: Loopy;
  webkitAudioContext?: typeof AudioContext;
}

interface Navigator {
  /** iPhone and iPad Safari: true inside the home screen app. */
  standalone?: boolean;
}

declare var Loopy: Loopy;
