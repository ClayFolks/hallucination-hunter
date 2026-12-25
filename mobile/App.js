// Made by Farbod Yekta.
import React, { useState } from "react";
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, Linking, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import { CONFIDENCE, buildSession, scoreHistory, auditSource } from "./src/core";
import data from "./data/rounds.json";
import checklist from "./data/checklist.json";
import knownData from "./data/known-sources.json";

const pct = (n) => Math.round(n * 100) + "%";
const TABS = [["train", "Train"], ["audit", "Check"], ["share", "Share"], ["record", "Record"]];
const COLORS = { ok: "#17653f", bad: "#b80f2a", caution: "#8a5200", unknown: "#8a5200" };

const Button = ({ label, onPress, solid, disabled }) => (
  <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, solid && s.solid, disabled && { opacity: 0.45 }]}>
    <Text style={[s.buttonText, solid && { color: "#fff" }]}>{label}</Text>
  </Pressable>
);

// Plots bars or points on a labelled axis without a chart library.
function Chart({ c }) {
  const H = 190;
  const pos = (v) => ((v - c.min) / (c.max - c.min)) * H;
  const span = c.x ? c.x[c.x.length - 1] - c.x[0] : 1;
  const left = (i) => (c.x ? ((c.x[i] - c.x[0]) / span) * 88 + 6 : ((i + 0.5) / c.values.length) * 100);
  return (
    <View accessible accessibilityLabel={c.labels.map((l, i) => l + ": " + c.values[i]).join(", ")}>
      <Text style={s.small}>{c.invert ? c.min : c.max}{c.unit}</Text>
      <View style={{ height: H, borderTopWidth: 1, borderBottomWidth: 1, borderColor: "#b9c4c8" }}>
        {c.values.map((v, i) => c.kind === "bar"
          ? <View key={i} style={{ position: "absolute", bottom: 0, height: pos(v), left: left(i) - 15 + "%", width: "30%", backgroundColor: i ? "#1262c4" : "#7e8d95" }} />
          : <View key={i} style={{ position: "absolute", [c.invert ? "top" : "bottom"]: pos(v) - 6, left: left(i) + "%", marginLeft: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: "#1262c4" }} />)}
      </View>
      <Text style={s.small}>{c.invert ? c.max : c.min}{c.unit}</Text>
      <View style={{ height: 24 }}>
        {c.labels.map((l, i) => (c.x && i > 2 && i < c.labels.length - 1 ? null : <Text key={i} style={[s.small, { position: "absolute", left: left(i) + "%", width: 56, marginLeft: -28, textAlign: "center" }]}>{l}</Text>))}
      </View>
    </View>
  );
}

function Exhibit({ r, open }) {
  const e = r.exhibit;
  if (!e) return null;
  if (e.quote) return <View style={s.sheet}><Text style={s.quote}>“{e.quote}”</Text><Text style={s.small}>{e.label}</Text></View>;
  if (e.claim) return <View style={s.sheet}><Text style={s.small}>The source says</Text><Text style={s.serif}>{e.source}</Text><Text style={[s.small, { marginTop: 14 }]}>The post says</Text><Text style={s.quote}>{e.claim}</Text></View>;
  const fair = open && r.reveal;
  return <View style={s.sheet}><Text style={s.quote}>{fair ? "The same data, drawn fairly" : e.caption}</Text><Chart c={fair ? { ...e.chart, ...r.reveal } : e.chart} /></View>;
}

function Train({ history, add }) {
  const [game, setGame] = useState(null);
  const [pick, setPick] = useState(null);
  const [sure, setSure] = useState(null);
  const [open, setOpen] = useState(false);
  const begin = (type) => { setGame({ list: buildSession(data.rounds, type), i: 0, right: 0 }); setPick(null); setSure(null); setOpen(false); };

  if (!game) return (
    <View>
      <Text style={s.h2}>Can you tell what is made up?</Text>
      <Text style={s.body}>Pick an answer and say how sure you are. Knowing when you might be wrong counts too.</Text>
      <View style={{ gap: 10, marginTop: 20 }}>
        <Button solid label="Start 8 mixed rounds" onPress={() => begin("mixed")} />
        {Object.entries(data.types).map(([k, t]) => <Button key={k} label={t} onPress={() => begin(k)} />)}
      </View>
    </View>
  );
  if (game.i >= game.list.length) return (
    <View><Text style={s.h2}>You caught {game.right} of {game.list.length}</Text><Button solid label="Play again" onPress={() => setGame(null)} /></View>
  );

  const r = game.list[game.i], correct = pick === r.answer;
  const lock = () => { setOpen(true); add({ id: r.id, type: r.type, correct, confidence: sure }); if (correct) setGame({ ...game, right: game.right + 1 }); };
  const next = () => { setGame({ ...game, i: game.i + 1 }); setPick(null); setSure(null); setOpen(false); };
  return (
    <View>
      <Text style={s.small}>{data.types[r.type]}, round {game.i + 1} of {game.list.length}</Text>
      <Text style={s.h2}>{r.prompt}</Text>
      <Exhibit r={r} open={open} />
      {r.options.map((o, n) => (
        <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: pick === n }} disabled={open} onPress={() => setPick(n)}
          style={[s.option, pick === n && { borderColor: "#1b2226" }, open && n === r.answer && { borderColor: COLORS.ok }, open && n === pick && !correct && { borderColor: COLORS.bad }]}>
          {open && n === r.answer && <Text style={[s.small, { color: COLORS.ok, fontWeight: "700" }]}>{r.type === "citation" ? "This is the fake" : "Correct answer"}</Text>}
          <Text style={s.body}>{typeof o === "string" ? o : o.text}</Text>
          {typeof o !== "string" && <Text style={s.small}>{o.doi}</Text>}
        </Pressable>
      ))}
      {!open ? (
        <View>
          <Text style={[s.body, s.bold, { marginTop: 10 }]}>How sure are you?</Text>
          <View style={s.sure}>{CONFIDENCE.map((c) => (
            <Pressable key={c} accessibilityRole="radio" accessibilityState={{ checked: sure === c }} onPress={() => setSure(c)} style={[s.sureItem, sure === c && s.solid]}><Text style={[s.buttonText, sure === c && { color: "#fff" }]}>{c}%</Text></Pressable>
          ))}</View>
          <Button solid label="Lock in answer" disabled={pick === null || sure === null} onPress={lock} />
        </View>
      ) : (
        <View style={{ gap: 10, marginTop: 8 }}>
          <Text style={[s.h2, { color: correct ? COLORS.ok : COLORS.bad, marginBottom: 0 }]}>{correct ? "Correct" : "Not quite"}</Text>
          <Text style={s.body}>{r.why}</Text>
          <Text style={s.body}><Text style={s.bold}>Next time: </Text>{r.habit}</Text>
          <Button solid label={game.i + 1 < game.list.length ? "Next round" : "See results"} onPress={next} />
          {history.length > 1 && <Text style={s.small}>Current streak: {scoreHistory(history).streak}</Text>}
        </View>
      )}
    </View>
  );
}

function Audit() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const run = async () => {
    setBusy(true); setRes(null);
    try { setRes(await auditSource(text, { known: knownData.sources })); }
    catch { setRes({ status: "unknown", headline: "Something went wrong", detail: "Try again in a minute.", checks: [] }); }
    setBusy(false);
  };
  return (
    <View>
      <Text style={s.h2}>Check a source</Text>
      <Text style={s.body}>Paste a paper title, full citation, DOI or web address.</Text>
      <TextInput accessibilityLabel="Source to check" multiline autoCapitalize="none" autoCorrect={false} style={s.input} value={text} onChangeText={setText} />
      <Button solid label={busy ? "Checking..." : "Check source"} disabled={busy || !text.trim()} onPress={run} />
      {res && (
        <View style={[s.sheet, { marginTop: 18 }]}>
          <Text style={[s.quote, { color: COLORS[res.status] }]}>{res.headline}</Text>
          <Text style={s.body}>{res.detail}</Text>
          {res.record && <Text style={[s.serif, { marginTop: 12 }]}>{res.record.title}. {res.record.authors.slice(0, 3).join(", ")}. {res.record.source}, {res.record.year}.</Text>}
          {res.link && <Pressable accessibilityRole="link" style={{ paddingVertical: 12 }} onPress={() => Linking.openURL(res.link).catch(() => {})}><Text style={[s.body, { color: "#0c56ad", textDecorationLine: "underline" }]}>Open the source</Text></Pressable>}
          <Text style={s.small}>{res.checks.map((c) => c.name + ": " + c.state).join(", ")}</Text>
        </View>
      )}
    </View>
  );
}

function Checklist({ done, setDone }) {
  return (
    <View>
      <Text style={s.h2}>Before you share</Text>
      <Text style={[s.body, s.bold, { marginBottom: 12 }]}>{done.length} of {checklist.items.length} done</Text>
      {checklist.items.map((it) => {
        const on = done.includes(it.id);
        return (
          <Pressable key={it.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setDone(on ? done.filter((x) => x !== it.id) : [...done, it.id])} style={s.check}>
            <View style={[s.box, on && { backgroundColor: COLORS.ok, borderColor: COLORS.ok }]}><Text style={{ color: "#fff", fontWeight: "800" }}>{on ? "✓" : ""}</Text></View>
            <Text style={[s.body, { flex: 1 }]}>{it.text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Record({ history }) {
  const r = scoreHistory(history);
  if (!r.rounds) return <View><Text style={s.h2}>My record</Text><Text style={s.body}>Play a few rounds and your scores will show up here.</Text></View>;
  const rows = [["Accuracy", pct(r.accuracy)], ["Average confidence", pct(r.averageConfidence)], ["Calibration", r.calibration + "/100"], ["Current streak", r.streak], ["Best streak", r.bestStreak],
    ...Object.entries(data.types).map(([k, t]) => [t, r.byType[k] ? pct(r.byType[k].accuracy) : "Not tried"])];
  return (
    <View><Text style={s.h2}>My record</Text>{rows.map(([a, b]) => <View key={a} style={s.row}><Text style={s.body}>{a}</Text><Text style={[s.body, s.bold]}>{b}</Text></View>)}
      <Text style={[s.small, { marginTop: 12 }]}>This record lasts until you close the app.</Text></View>
  );
}

export default function App() {
  const [tab, setTab] = useState("train");
  const [history, setHistory] = useState([]);
  const [done, setDone] = useState([]);
  return (
    <SafeAreaView style={s.screen}>
      <StatusBar style="light" />
      <View style={s.header}>
        <Text style={s.h1}>Hallucination Hunter</Text>
        <View style={{ flexDirection: "row" }}>{TABS.map(([k, t]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={[s.tab, tab === k && { borderColor: "#ffe33d" }]}><Text style={{ color: "#fff", fontSize: 16, fontWeight: tab === k ? "700" : "400" }}>{t}</Text></Pressable>
        ))}</View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 56 }} keyboardShouldPersistTaps="handled">
        <View style={tab !== "train" && { display: "none" }}><Train history={history} add={(h) => setHistory((x) => [...x, h])} /></View>
        {tab === "audit" && <Audit />}
        {tab === "share" && <Checklist done={done} setDone={setDone} />}
        {tab === "record" && <Record history={history} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#dde4e6" },
  header: { backgroundColor: "#1b2226", paddingHorizontal: 12, paddingTop: 30 },
  h1: { color: "#fff", fontSize: 22, fontWeight: "700", fontFamily: "serif", paddingHorizontal: 6 },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderColor: "transparent" },
  h2: { fontSize: 27, lineHeight: 33, fontWeight: "700", fontFamily: "serif", color: "#1b2226", marginBottom: 12 },
  body: { fontSize: 17, lineHeight: 25, color: "#1b2226" },
  bold: { fontWeight: "700" },
  small: { fontSize: 15, lineHeight: 21, color: "#505c62" },
  serif: { fontSize: 18, lineHeight: 26, fontFamily: "serif", color: "#1b2226" },
  quote: { fontSize: 21, lineHeight: 29, fontFamily: "serif", fontWeight: "700", color: "#1b2226", marginBottom: 8 },
  sheet: { backgroundColor: "#fff", padding: 18, marginBottom: 14 },
  option: { backgroundColor: "#fff", borderWidth: 2, borderColor: "#fff", padding: 14, marginBottom: 10 },
  sure: { flexDirection: "row", marginVertical: 10, borderWidth: 1, borderColor: "#1b2226" },
  sureItem: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#1b2226" },
  button: { minHeight: 48, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#1b2226", paddingHorizontal: 16 },
  solid: { backgroundColor: "#1b2226" },
  buttonText: { fontSize: 16, fontWeight: "700", color: "#1b2226" },
  input: { minHeight: 110, backgroundColor: "#fff", borderWidth: 2, borderColor: "#1b2226", padding: 12, fontSize: 17, color: "#1b2226", textAlignVertical: "top", marginVertical: 14 },
  check: { flexDirection: "row", gap: 14, backgroundColor: "#fff", padding: 14, marginBottom: 2 },
  box: { width: 26, height: 26, borderWidth: 2, borderColor: "#505c62", alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: 1, borderColor: "#b9c4c8" },
});
