// Scryfall-style search queries: terms joined by AND, "or", "-" to negate,
// brackets to group. A term is either a bare word (matched by the caller as a
// name search) or key + operator + value: `r:black`, `year>=2025`,
// `o:"skill cooldown"`. The caller supplies what each key means; this module
// only parses and evaluates.

export type QueryOp = ":" | "=" | "!=" | ">" | ">=" | "<" | "<=";

export type QueryNode =
  | { kind: "and"; items: QueryNode[] }
  | { kind: "or"; items: QueryNode[] }
  | { kind: "not"; item: QueryNode }
  | { kind: "term"; key: string | null; op: QueryOp; value: string };

type Tok = { t: "(" } | { t: ")" } | { t: "or" } | { t: "-" } | { t: "word"; text: string };

const TERM = /^([a-z][a-z0-9_]*)(!=|>=|<=|:|=|>|<)(.*)$/i;

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "(" || c === ")") { out.push({ t: c }); i++; continue; }
    if (c === "-" && i + 1 < src.length && !/\s/.test(src[i + 1])) { out.push({ t: "-" }); i++; continue; }
    // a word runs to whitespace or ")"; quoted parts may hold both
    let text = "";
    while (i < src.length && !/\s/.test(src[i]) && src[i] !== ")" && !(src[i] === "(" && text === "")) {
      if (src[i] === '"') {
        const end = src.indexOf('"', i + 1);
        const stop = end < 0 ? src.length : end;
        text += src.slice(i, stop + 1);
        i = stop + 1;
      } else {
        text += src[i++];
      }
    }
    if (text.toLowerCase() === "or") out.push({ t: "or" });
    else if (text) out.push({ t: "word", text });
    else i++;
  }
  return out;
}

const unquote = (s: string) => s.replace(/^"(.*?)"?$/, "$1");

function termOf(text: string): QueryNode {
  const m = text.match(TERM);
  if (m) return { kind: "term", key: m[1].toLowerCase(), op: m[2] as QueryOp, value: unquote(m[3]) };
  return { kind: "term", key: null, op: ":", value: unquote(text) };
}

/** Parses a query; an empty query gives an empty AND (matches everything). */
export function parseQuery(src: string): QueryNode {
  const toks = tokenize(src);
  let p = 0;
  const parseOr = (): QueryNode => {
    const items = [parseAnd()];
    while (toks[p]?.t === "or") { p++; items.push(parseAnd()); }
    return items.length === 1 ? items[0] : { kind: "or", items };
  };
  const parseAnd = (): QueryNode => {
    const items: QueryNode[] = [];
    while (p < toks.length && toks[p].t !== ")" && toks[p].t !== "or") items.push(parseUnary());
    return items.length === 1 ? items[0] : { kind: "and", items };
  };
  const parseUnary = (): QueryNode => {
    const tok = toks[p++];
    if (tok.t === "-") return p < toks.length ? { kind: "not", item: parseUnary() } : { kind: "and", items: [] };
    if (tok.t === "(") {
      const inner = parseOr();
      if (toks[p]?.t === ")") p++;
      return inner;
    }
    if (tok.t === "word") return termOf(tok.text);
    return { kind: "and", items: [] };
  };
  const root = parseOr();
  // stray ")" ends parseOr early: keep reading the rest as more AND terms
  const rest: QueryNode[] = [];
  while (p < toks.length) {
    if (toks[p].t === ")") { p++; continue; }
    rest.push(parseOr());
  }
  return rest.length ? { kind: "and", items: [root, ...rest] } : root;
}

/** Every term in the query, for checking which keys it uses. */
export function queryTerms(node: QueryNode): Extract<QueryNode, { kind: "term" }>[] {
  if (node.kind === "term") return [node];
  if (node.kind === "not") return queryTerms(node.item);
  return node.items.flatMap(queryTerms);
}

/** A term test: true / false, or undefined when the key is unknown. */
export type TermTest<T> = (item: T, term: Extract<QueryNode, { kind: "term" }>) => boolean | undefined;

/** Evaluates the query; a term whose key is unknown matches nothing. */
export function matchQuery<T>(node: QueryNode, item: T, test: TermTest<T>): boolean {
  switch (node.kind) {
    case "and": return node.items.every((n) => matchQuery(n, item, test));
    case "or": return node.items.some((n) => matchQuery(n, item, test));
    case "not": return !matchQuery(node.item, item, test);
    case "term": return test(item, node) ?? false;
  }
}

/** Compares a number with a term's value; ":" and "=" mean equal. */
export function compareNumber(n: number | null | undefined, op: QueryOp, value: string): boolean {
  const v = Number(value);
  if (n == null || !Number.isFinite(v)) return false;
  switch (op) {
    case ":": case "=": return n === v;
    case "!=": return n !== v;
    case ">": return n > v;
    case ">=": return n >= v;
    case "<": return n < v;
    case "<=": return n <= v;
  }
}

/** Compares text: ":" contains, "=" equal, "!=" not equal, ordering by string. */
export function compareText(s: string | null | undefined, op: QueryOp, value: string): boolean {
  if (s == null) return false;
  const a = s.toLowerCase();
  const b = value.toLowerCase();
  switch (op) {
    case ":": return a.includes(b);
    case "=": return a === b;
    case "!=": return a !== b;
    case ">": return a > b;
    case ">=": return a >= b;
    case "<": return a < b;
    case "<=": return a <= b;
  }
}
