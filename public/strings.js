// All UI strings in one place (German for v1).
export const S = {
  sections: { jetzt: 'Jetzt', kurz: 'Kurz', laeuft: 'Läuft', weg: 'Kann weg' },
  all: 'Alle',
  updated: (min) => (min < 1 ? 'gerade eben' : `vor ${min} Min`),
  refresh: 'Aktualisieren',
  loading: 'Lade Sessions …',
  loadError: 'Sessions konnten nicht geladen werden.',
  empty: 'Keine offenen Sessions. Alles erledigt.',
  needed: 'Was ansteht',
  leftovers: 'Bleibt liegen',
  unpushed: (n) => `${n} ${n === 1 ? 'Commit' : 'Commits'} nicht hochgeladen`,
  dirty: 'Änderungen nicht committet',
  pr: (p) => `Pull Request #${p.number} nicht gemergt`,
  question: (q) => `Offene Frage: ${q}`,
  deadline: (d) => {
    const today = new Date().toLocaleDateString('sv');
    if (d === today) return 'Frist heute';
    return `Frist: ${new Date(`${d}T12:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })}`;
  },
  lastActivity: 'Zuletzt aktiv',
  openInClaude: 'In Claude öffnen',
  resumeCmd: 'Befehl zum Fortsetzen',
  copy: 'Kopieren',
  copied: 'Kopiert',
  close: 'Schließen',
  running: 'arbeitet',
  archive: 'Archivieren',
  archiveNav: 'Archiv',
  back: 'Zurück',
  archiveEmpty: 'Nichts gefunden.',
  started: 'Erste Nachricht',
  ended: 'Letzte Antwort',
  resume: 'Fortsetzen',
  resumed: 'Session wird fortgesetzt',
  archived: (n) => `${n} archiviert`,
  skipped: (names) => `${names.join(', ')} übersprungen (Reste offen)`,
  undo: 'Rückgängig',
  tidy: 'Aufräumen',
  actionFailed: 'Hat nicht geklappt. Bitte nochmal versuchen.',
  assignProject: 'Projekt zuordnen',
  changeProject: 'Projekt ändern',
  pickTitle: (repo) => `Projekt für ${repo}`,
  pickHint: (repo) => `Gilt für alle Sessions aus ${repo}.`,
  newProjectPlaceholder: 'Neues Projekt',
  create: 'Neu anlegen',
  removeProject: 'Zuordnung entfernen',
  ago: (iso) => {
    const min = Math.round((Date.now() - new Date(iso)) / 60000);
    if (min < 60) return `vor ${Math.max(min, 1)} Min`;
    if (min < 60 * 24) return `vor ${Math.round(min / 60)} Std`;
    return `vor ${Math.round(min / 1440)} Tagen`;
  },
};
