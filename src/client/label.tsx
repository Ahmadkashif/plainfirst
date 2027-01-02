"use client";
import { useMemo, useState } from "react";
import { nameOf } from "@/engine/allergens";
import { readIngredients } from "@/engine/read";
const FIRST = "Enriched flour, sugar, ghee, almond paste, whole eggs, soybean oil, tahini, natural flavor, salt.";
/** The real reader on a printed label. It runs in the page, so nothing that is typed here is sent. */
export function Label() {
  const [text, setText] = useState(FIRST), got = useMemo(() => readIngredients(text.slice(0, 3000)), [text]);
  return (
    <div className="reader">
      <div className="label"><label htmlFor="ing">Ingredients</label><textarea id="ing" rows={6} maxLength={3000} value={text} onChange={e => setText(e.target.value)} spellCheck={false} /><p>Change the text, or paste a label of yours. It stays in this page.</p></div>
      <div className="reads" role="status"><h3>Found</h3>{got.sure.length ? <ul>{got.sure.map(s => <li key={s.key}><b>{nameOf(s.key)}</b><span>{s.word}</span></li>)}</ul> : <p>{got.unknown.length + got.ask.length ? "Nothing yet. See what it asks." : "No allergen named."}</p>}{got.ask.length + got.unknown.length > 0 && <><h3>Asks a person</h3><ul>{got.unknown.map(u => <li key={u}><b>{u}</b><span>We don&apos;t know what this is made of.</span></li>)}{got.ask.map(a => <li key={a.word + a.group}><b>{a.word}</b><span>{a.question}</span></li>)}</ul></>}</div>
    </div>
  );
}
