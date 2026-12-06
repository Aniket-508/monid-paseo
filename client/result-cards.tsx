import { copyText, ExternalLink, useToast } from "@getpaseo/plugin/client/ui";
import { useMemo, useState, type ComponentProps } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import type { Receipt } from "../shared/monid";
import { normalizeResultCards, type ResultCard, type ResultLink } from "../shared/result-cards";
import { Button } from "./ui";

type Styles = ComponentProps<typeof Button>["styles"];
type ResultValue = Exclude<Receipt["result"], undefined>;
type PreviewLabel = "map preview" | "photo" | "image preview";

const cardLabels = { web: "Web result", place: "Place", media: "Media", record: "Record" };
const groupLabels = { web: "Web results", place: "Places", media: "Media results", record: "Records" };
const layout = StyleSheet.create({
  split: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  pane: { flexBasis: 280, flexGrow: 1, flexShrink: 1, minWidth: 0 },
  mapPane: { flexGrow: 2, alignSelf: "flex-start" },
  image: { width: "100%", height: 180, borderRadius: 6 },
  map: { height: 240 },
});

function ResultAction({ link, label }: { link: ResultLink; label: string }) {
  const toast = useToast();
  return (
    <ExternalLink href={link.href} onError={() => toast.error("Could not open the link.")}>
      {`${label} · ${link.host}`}
    </ExternalLink>
  );
}

function Preview({ styles, link, label }: { styles: Styles; link: ResultLink; label: PreviewLabel }) {
  const [state, setState] = useState<"hidden" | "visible" | "failed">("hidden");
  return (
    <View style={styles.list}>
      {state === "visible" && (
        <Image
          accessible
          accessibilityLabel={`Provider ${label}`}
          resizeMode="contain"
          source={{ uri: link.href }}
          style={[layout.image, label === "map preview" && layout.map]}
          onError={() => setState("failed")}
        />
      )}
      {state === "failed" && <Text accessibilityLiveRegion="polite" style={styles.muted}>Could not load the {label}.</Text>}
      <View style={styles.row}>
        <Button
          styles={styles}
          label={`${state === "hidden" ? "Show" : "Hide"} ${label}`}
          onPress={() => setState(state === "hidden" ? "visible" : "hidden")}
        />
        {state === "hidden" && <Text style={styles.muted}>Loads from {link.host}</Text>}
      </View>
    </View>
  );
}

function Card({ card, styles }: { card: ResultCard; styles: Styles }) {
  return (
    <View style={styles.card}>
      <Text style={styles.muted}>{cardLabels[card.kind]}{card.rank !== undefined ? ` · #${card.rank}` : ""}</Text>
      {card.title && <Text accessibilityRole="header" selectable style={styles.heading}>{card.title}</Text>}
      {card.kind === "web" && (
        <>
          {card.site && <Text selectable style={styles.muted}>{card.site}</Text>}
          {card.snippet && <Text selectable style={styles.text}>{card.snippet}</Text>}
          {card.link && <ResultAction label="Open source" link={card.link} />}
        </>
      )}
      {card.kind === "place" && (
        <>
          {card.address && <Text selectable style={styles.text}>{card.address}</Text>}
          {(card.rating !== undefined || card.reviews !== undefined) && (
            <View style={styles.row}>
              {card.rating !== undefined && <Text selectable style={styles.muted}>Rating: {card.rating}</Text>}
              {card.reviews !== undefined && <Text selectable style={styles.muted}>{card.reviews} {card.reviews === 1 ? "review" : "reviews"}</Text>}
            </View>
          )}
          {(card.map || card.website) && (
            <View style={styles.row}>
              {card.map && <ResultAction label="Open map" link={card.map} />}
              {card.website && <ResultAction label="Open website" link={card.website} />}
            </View>
          )}
          {card.mapPreview && <Preview key={`map:${card.mapPreview.href}`} styles={styles} link={card.mapPreview} label="map preview" />}
          {card.photo && <Preview key={`photo:${card.photo.href}`} styles={styles} link={card.photo} label="photo" />}
        </>
      )}
      {card.kind === "media" && (
        <>
          {card.image && <Preview key={card.image.href} styles={styles} link={card.image} label="image preview" />}
          {card.video && <ResultAction label="Open video" link={card.video} />}
        </>
      )}
      {card.kind === "record" && (
        <>
          {card.summary && <Text selectable style={styles.text}>{card.summary}</Text>}
          {card.fields.map(({ label, value }, index) => (
            <Text key={index} selectable style={styles.text}>{label}: {value}</Text>
          ))}
          {card.link && <ResultAction label="Open source" link={card.link} />}
        </>
      )}
    </View>
  );
}

function RawOutput({ styles, value, initiallyExpanded }: { styles: Styles; value: ResultValue; initiallyExpanded: boolean }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const toast = useToast();
  const json = useMemo(() => expanded ? JSON.stringify(value, null, 2) : undefined, [expanded, value]);
  const visible = json?.slice(0, 4000).split("\n", 30).join("\n");
  const truncated = json !== undefined && visible !== undefined && visible.length < json.length;

  async function copy() {
    try {
      await copyText(json ?? JSON.stringify(value, null, 2));
      toast.show("Copied raw output", { variant: "success" });
    } catch {
      toast.error("Could not copy JSON to the clipboard.");
    }
  }

  return (
    <View style={styles.list}>
      <Text accessibilityRole="header" style={styles.heading}>Raw output</Text>
      <View style={styles.row}>
        <Button styles={styles} label={expanded ? "Hide raw output" : "Show raw output"} onPress={() => setExpanded(!expanded)} />
        <Button styles={styles} label="Copy raw output" onPress={() => { void copy(); }} />
      </View>
      {expanded && <Text selectable style={styles.code}>{visible}{truncated ? "\n…" : ""}</Text>}
      {truncated && <Text style={styles.muted}>Preview truncated. Copy raw output for the full JSON.</Text>}
    </View>
  );
}

function ResultDetails({ styles, value }: { styles: Styles; value: ResultValue }) {
  const model = useMemo(() => normalizeResultCards(value), [value]);
  if (model.kind === "raw") {
    return (
      <View style={styles.list}>
        <Text style={styles.muted}>No structured preview is available for this output.</Text>
        <RawOutput styles={styles} value={value} initiallyExpanded />
      </View>
    );
  }
  const first = model.cards[0].kind;
  const group = model.cards.every((card) => card.kind === first) ? groupLabels[first] : "Result cards";
  return (
    <View style={styles.list}>
      <Text accessibilityRole="header" style={styles.heading}>{group}</Text>
      {model.query && <Text selectable style={styles.text}>{model.query}</Text>}
      <Text style={styles.muted}>Showing {model.cards.length} of {model.total} {model.total === 1 ? "result" : "results"}</Text>
      <View style={model.mapPreview && layout.split}>
        {model.mapPreview && (
          <View style={[styles.card, layout.pane, layout.mapPane]}>
            <Preview key={model.mapPreview.href} styles={styles} link={model.mapPreview} label="map preview" />
          </View>
        )}
        <View style={[styles.list, model.mapPreview && layout.pane]}>
          {model.cards.map((card, index) => <Card key={index} card={card} styles={styles} />)}
        </View>
      </View>
      <RawOutput styles={styles} value={value} initiallyExpanded={false} />
    </View>
  );
}

export function ResultCards({ styles, value, requireReveal }: { styles: Styles; value: ResultValue; requireReveal: boolean }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={styles.list}>
      {requireReveal && (
        <>
          <Text style={styles.muted}>Result details may contain identifiers.</Text>
          <Button styles={styles} label={revealed ? "Hide result details" : "Review result details"} onPress={() => setRevealed(!revealed)} />
        </>
      )}
      {(!requireReveal || revealed) && <ResultDetails styles={styles} value={value} />}
    </View>
  );
}
