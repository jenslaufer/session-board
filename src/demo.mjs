// Demo data: 11 invented sessions (for --demo, tests and screenshots).
import { buildBoard } from './board.mjs';

const H = 3600e3, D = 24 * H;
const R = '/home/demo/repos/';
const S = [
  ['d01', 'jetzt', 'Quartalsbericht', 'Buchhaltung: Quartalsbericht Q4', 'buchhaltungPy', 'Frist heute', 0.33, { deadline: 'TODAY', todos: ['Zahlen für Q4 freigeben?', 'Fehlende Belege für März nachreichen', 'Bericht heute abschicken?'] }],
  ['d02', 'jetzt', 'PR #524', 'Launch Kit: Kontaktliste schneller', 'launch-kit', 'mergen?', 1, { todos: ['Prüfung grün → „mergen“ sagen, danach Deploy'], prs: [{ number: 524, title: 'Kontaktliste schneller', url: 'https://github.com/' }] }],
  ['d03', 'jetzt', 'Newsletter', 'ExtCharge: Newsletter-Entwurf', 'extcharge', 'senden?', 3, { todos: ['An die Abonnenten senden?', 'Betreff kürzen?'] }],
  ['d04', 'jetzt', '5 More Minutes', 'Spiel „Just 5 More Minutes“: Launch', 'incremental-games', 'Launch', 2, { todos: ['itch.io-Seite einrichten (~10 Min)', 'auf „Public“ stellen', 'Reddit-Posts freigeben'], unpushed: 2 }],
  ['d05', 'kurz', 'Uninstall-Zähler', 'FinGrab: Uninstall-Zähler fertig', 'fingrab', 'ja/nein?', 4, { todos: ['Handtest-Schritt ins Protokoll?'] }],
  ['d06', 'kurz', 'Netzwerk-Sim', 'Netzwerk-Simulation: PR gemergt', 'network-success-sim', 'weiter?', 20, { todos: ['Folge-PR für Fitness-Satz?', 'Weiter mit Angriffsmodus oder Erfolgsgesetzen?'] }],
  ['d07', 'kurz', 'Repo-Umbau', 'Blorbix: Repo-Umbau fertig', 'nexar-games', 'wartet', 5, { todos: ['„Ordner umbenennen“ sagen, erst wenn die Spiel-Sessions beendet sind'] }],
  ['d08', 'laeuft', 'Figur-Entwürfe', 'Blorbix-Figur: neue Design-Runde', 'incremental-games', '', 0.2, { running: true, summary: 'Claude entwirft Varianten, du bekommst sie zum Auswählen.' }],
  ['d09', 'weg', 'Kippball', 'Kippball (Stadionspiel)', 'web-game', '', 22, { summary: 'Gemergt, alles hochgeladen.' }],
  ['d10', 'weg', 'Dino Dig', 'Dino Dig Museum (Roblox)', 'roblox-game', '', 48, { summary: 'Alles hochgeladen.' }],
  ['d11', 'weg', 'DNS-Umzug', 'DNS nexar → blorbix', 'nexar-games', '', 6, { openQuestion: 'Alte Domain kündigen?', summary: 'Erledigt.' }],
];

export const DEMO_PROJECTS = {
  [R + 'buchhaltungPy']: 'Buchhaltung', [R + 'launch-kit']: 'Launch Kit', [R + 'extcharge']: 'ExtCharge',
  [R + 'incremental-games']: 'Blorbix', [R + 'nexar-games']: 'Blorbix', [R + 'fingrab']: 'FinGrab',
  [R + 'web-game']: 'Web Game', [R + 'roblox-game']: 'Roblox',
};

export function demoEntries(now = new Date()) {
  const today = now.toLocaleDateString('sv');
  return S.map(([id, section, shortTitle, title, repo, keyword, hoursAgo, x]) => ({
    live: { sessionId: id, cwd: R + repo, running: Boolean(x.running) },
    meta: { sessionId: id, cwd: R + repo, title, mtimeMs: now.getTime() - hoursAgo * H, bridgeId: null },
    leftovers: { unpushed: x.unpushed || 0, dirty: false, prs: x.prs || [] },
    c: { section, shortTitle, keyword, todos: x.todos || [], deadline: x.deadline === 'TODAY' ? today : null, openQuestion: x.openQuestion || null, summary: x.summary || '' },
  }));
}

export const demoBoard = (state = { archived: [] }, projects = {}, now = new Date()) =>
  buildBoard({ entries: demoEntries(now), config: { projects: { ...DEMO_PROJECTS, ...projects }, resumeCommand: null }, state, now, notices: ['Beispieldaten'] });

const OLD = [
  ['a01', 'Kippball: erste Version', 'web-game', 30, 'Baue ein Stadionspiel mit Kippball-Mechanik'],
  ['a02', 'Bilanz 2025 abschließen', 'buchhaltungPy', 300, 'Jahresabschluss 2025 vorbereiten'],
  ['a03', 'Landing Page FinGrab', 'fingrab', 120, 'Neue Landing Page mit Preisen'],
  ['a04', 'Launch Kit: Tenant anlegen', 'launch-kit', 60, 'Tenant für neue Idee anlegen'],
  ['a05', 'Roblox: Museum-Level', 'roblox-game', 200, 'Zweites Level für Dino Dig'],
  ['a06', 'Netzwerk-Simulation Start', 'network-success-sim', 400, 'Barabási-Modell simulieren'],
];
export const demoArchiveIndex = (now = Date.now()) => Object.fromEntries(OLD.map(([id, title, repo, hoursAgo, prompt]) => [id, {
  sessionId: id, cwd: R + repo, title, firstPrompt: prompt, lastAssistant: 'Erledigt.', mtimeMs: now - hoursAgo * H, size: 1,
}]));
