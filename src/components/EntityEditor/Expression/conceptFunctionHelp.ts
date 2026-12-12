import type { ExpressionFunction } from '@onto-med/top-api'

// Local help for the document-query functions offered by concept repositories.
const en = {
  fallback: 'No local documentation is available for this function.',
  errors: {
    root: 'SubTree root must be a direct concept reference. Select a concept to replace this argument.',
    integer: 'Enter a single integer literal in the range −2147483648 to 2147483647.',
    startDepth:
      'startDepth must be ≥ 0 and must not exceed maxDepth when maxDepth is bounded (≥ 0).',
    arity: 'Too many arguments. Extra saved arguments are retained; remove them explicitly.',
  },
  functions: {
    Entity:
      'Concept reference: select a single or composite concept to use its vocabulary/query. Example: select concept A. This is a reference, not an Entity(...) function call.',
    Constant:
      'Literal value: enter a value directly, for example "heart failure" or 2. Number, date/time and text inputs are available. Named predefined constants are not offered in this concept editor.',
    SubTree:
      'SubTree(root [, maxDepth [, startDepth]]): combines vocabulary from the selected concept hierarchy depths with OR. Root is a direct concept reference at depth 0; both bounds are inclusive. Defaults: maxDepth = −1 (any negative value means unlimited), startDepth = 0. Depths are integer literals; startDepth must be ≥ 0 and ≤ maxDepth when bounded. Examples: SubTree(A) includes the root and all descendants; SubTree(A, 1, 1) selects children only; SubTree(A, -1, 1) selects all descendants without the root. An empty vocabulary selection is an error. Membership is dynamic: later additions or removals within the selected depths change the query.',
    AND: 'AND(A, B, …): all argument queries must match (at least two arguments). Example: A AND B.',
    OR: 'OR(A, B, …): at least one argument query must match (at least two arguments). Example: A OR B.',
    NOT: 'NOT(A): excludes matches of its single argument. Example: A AND NOT(B).',
    Dist: 'Dist(A, distance): adds Elasticsearch ~distance to each vocabulary term: fuzzy matching for single words, proximity/slop for phrases. Use terms, not composed queries (already composed queries are unchanged). Example: Dist(A, 2). The distance is a numeric literal.',
    XProd:
      'XProd(A, B): creates quoted phrases from every vocabulary combination of A followed by B. Use vocabulary terms, not composed queries. Example: {red, blue} × {car, bike} produces "red car", "red bike", "blue car", "blue bike" (combined with OR). This is not Boolean AND.',
  } as Record<string, string>,
}
const de: typeof en = {
  fallback: 'Für diese Funktion ist keine lokale Dokumentation verfügbar.',
  errors: {
    root: 'Die SubTree-Wurzel muss eine direkte Konzeptreferenz sein. Zum Ersetzen ein Konzept auswählen.',
    integer: 'Ein einzelnes Ganzzahlliteral im Bereich −2147483648 bis 2147483647 eingeben.',
    startDepth:
      'startDepth muss ≥ 0 sein und darf ein begrenztes maxDepth (≥ 0) nicht überschreiten.',
    arity:
      'Zu viele Argumente. Zusätzliche gespeicherte Argumente bleiben erhalten und müssen ausdrücklich entfernt werden.',
  },
  functions: {
    Entity:
      'Konzeptreferenz: ein Einzel- oder zusammengesetztes Konzept auswählen, um dessen Vokabular/Abfrage zu verwenden. Beispiel: Konzept A auswählen. Dies ist eine Referenz, kein Funktionsaufruf Entity(...).',
    Constant:
      'Literalwert: einen Wert direkt eingeben, beispielsweise "Herzinsuffizienz" oder 2. Zahl-, Datum/Zeit- und Texteingaben sind verfügbar. Vordefinierte benannte Konstanten werden in diesem Konzepteditor nicht angeboten.',
    SubTree:
      'SubTree(root [, maxDepth [, startDepth]]): verknüpft Vokabular aus den gewählten Tiefen der Konzepthierarchie mit ODER. Die Wurzel ist eine direkte Konzeptreferenz auf Tiefe 0; beide Grenzen sind eingeschlossen. Standard: maxDepth = −1 (jeder negative Wert bedeutet unbegrenzt), startDepth = 0. Tiefen sind Ganzzahlliterale; startDepth muss ≥ 0 sein und darf ein begrenztes Maximum nicht überschreiten. Beispiele: SubTree(A) enthält die Wurzel und alle Nachfahren; SubTree(A, 1, 1) nur direkte Kinder; SubTree(A, -1, 1) alle Nachfahren ohne Wurzel. Eine leere Vokabularauswahl ist ein Fehler. Die Auswahl ist dynamisch: Spätere Ergänzungen oder Löschungen innerhalb der gewählten Tiefen ändern die Abfrage.',
    AND: 'AND(A, B, …): alle Argumentabfragen müssen zutreffen (mindestens zwei Argumente). Beispiel: A AND B.',
    OR: 'OR(A, B, …): mindestens eine Argumentabfrage muss zutreffen (mindestens zwei Argumente). Beispiel: A OR B.',
    NOT: 'NOT(A): schließt Treffer des einzigen Arguments aus. Beispiel: A AND NOT(B).',
    Dist: 'Dist(A, distance): ergänzt jeden Vokabulareintrag um Elasticsearch ~distance: unscharfe Suche für Einzelwörter, Wortabstand/Slop für Phrasen. Für Terme, nicht für zusammengesetzte Abfragen (diese bleiben unverändert). Beispiel: Dist(A, 2). Die Distanz ist ein numerisches Literal.',
    XProd:
      'XProd(A, B): bildet zitierte Phrasen aus allen Vokabularkombinationen von A gefolgt von B. Für Vokabularterme, nicht für zusammengesetzte Abfragen. Beispiel: {rot, blau} × {Auto, Rad} ergibt "rot Auto", "rot Rad", "blau Auto", "blau Rad" (mit ODER verknüpft). Dies ist kein boolesches UND.',
  },
}

export function getConceptFunctionHelp(locale: string) {
  return locale.toLowerCase().startsWith('de') ? de : en
}

// Escape every text fragment before adding the formatter's own HTML markup.
export function escapeConceptDocText(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entities[character]!
  })
}

function formatDocText(text: string): string {
  // Only recognize notation already present in these local strings, not HTML/Markdown.
  const code =
    /\b(?:SubTree|AND|OR|NOT|Dist|XProd|Entity)\([^)]*\)|\bA (?:AND NOT\(B\)|AND B|OR B)|"[^"]*"/g
  let end = 0
  let html = ''
  for (const match of text.matchAll(code)) {
    html += escapeConceptDocText(text.slice(end, match.index))
    html += `<code>${escapeConceptDocText(match[0])}</code>`
    end = match.index + match[0].length
  }
  return html + escapeConceptDocText(text.slice(end))
}

// Returns safe HTML for the local Concept help dialog, never external documentation.
export function getConceptFunctionDoc(locale: string, fun?: ExpressionFunction): string {
  const help = getConceptFunctionHelp(locale)
  const description = Object.hasOwn(help.functions, fun?.id || '')
    ? help.functions[fun!.id]!
    : help.fallback
  const paragraphs = description.split(/(?<=\.)\s+(?=[A-ZÄÖÜ])/).map((paragraph) => {
    const examples = /^(Examples?|Beispiele?): (.*)$/.exec(paragraph)
    if (!examples) return `<p>${formatDocText(paragraph)}</p>`
    return `<p><strong>${escapeConceptDocText(examples[1])}:</strong></p><ul>${examples[2]!
      .split(/;\s+/)
      .map((example) => `<li>${formatDocText(example)}</li>`)
      .join('')}</ul>`
  })
  if (fun) {
    const german = locale.toLowerCase().startsWith('de')
    const min = fun.minArgumentNumber ?? '?'
    const max = fun.maxArgumentNumber ?? (german ? 'unbegrenzt' : 'unlimited')
    paragraphs.push(
      `<p><strong>${escapeConceptDocText(fun.id)}</strong></p><ul>` +
        `<li>${german ? 'Argumentanzahl' : 'Argument count'}: <code>${escapeConceptDocText(min)}–${escapeConceptDocText(max)}</code></li>` +
        `<li>Notation: <code>${escapeConceptDocText(fun.notation || '?')}</code></li>` +
        `<li>${german ? 'Kategorie' : 'Category'}: <code>${escapeConceptDocText(fun.type || '?')}</code></li></ul>`,
    )
  }
  return paragraphs.join('')
}
