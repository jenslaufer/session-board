// Shared JSDoc types (see plan "Shared types").
/** @typedef {{sessionId:string, cwd:string, running:boolean, pid?:number, name?:string, startedAt?:number}} LiveSession */
/** @typedef {{sessionId:string, cwd:string|null, title:string, firstPrompt:string, lastPrompt:string,
 *   lastUser:string, lastAssistant:string, branch:string|null, bridgeId:string|null, mtimeMs:number, path:string}} Meta */
/** @typedef {{unpushed:number, dirty:boolean, prs:{number:number,title:string,url:string}[]}} Leftovers */
/** @typedef {{section:'jetzt'|'kurz'|'laeuft'|'weg', shortTitle:string, keyword:string, todos:string[],
 *   deadline:string|null, openQuestion:string|null, summary:string}} Classification */
/** @typedef {{id:string, shortTitle:string, title:string, project:string|null, repo:string, cwd:string,
 *   keyword:string, warn:boolean, todos:string[], deadline:string|null, openQuestion:string|null,
 *   leftovers:Leftovers, lastActivity:string, running:boolean, openUrl:string|null, resumeCmd:string}} Row */
/** @typedef {{generatedAt:string, counts:Record<string,number>, projects:string[],
 *   sections:{key:string, items:Row[]}[], notices:string[]}} Board */
export {};
