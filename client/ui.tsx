import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { copyText, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useMemo, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";
import type { Money } from "../shared/monid";

export type Theme = PluginScreenProps["theme"];

type Styles =
  & Record<"screen" | "content" | "card" | "list" | "row" | "searchRow" | "searchInput" |
    "button" | "primary" | "pressed" | "disabled", ViewStyle>
  & Record<"title" | "heading" | "text" | "muted" | "input" | "editor" | "code" |
    "primaryLabel" | "buttonLabel", TextStyle>;

export function useMonidStyles({ colors }: Theme) {
  return useMemo(() => StyleSheet.create<Styles>({
    screen: { flex: 1, backgroundColor: colors.surface0 },
    content: { width: "100%", maxWidth: 840, alignSelf: "center", gap: 18 },
    card: {
      padding: 14, gap: 10, borderRadius: 10, borderWidth: 1,
      backgroundColor: colors.surface1, borderColor: colors.border,
    },
    list: { gap: 10 },
    row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
    searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    title: { fontSize: 22, fontWeight: "700", color: colors.foreground },
    heading: { fontSize: 16, fontWeight: "700", color: colors.foreground },
    text: { fontSize: 14, color: colors.foreground },
    muted: { fontSize: 13, color: colors.foregroundMuted },
    input: {
      minHeight: 44, padding: 10, borderRadius: 6, borderWidth: 1,
      backgroundColor: colors.surface0, borderColor: colors.border, color: colors.foreground,
    },
    searchInput: { flex: 1, minWidth: 0 },
    editor: {
      minHeight: 116, maxHeight: 270, fontSize: 13, textAlignVertical: "top",
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    },
    code: {
      padding: 10, borderRadius: 6, backgroundColor: colors.surface0, color: colors.foreground,
      fontSize: 12, lineHeight: 18, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    },
    button: {
      alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 12,
      borderRadius: 6, borderWidth: 1, borderColor: colors.border,
    },
    primary: { backgroundColor: colors.accent, borderColor: colors.accent },
    primaryLabel: { color: colors.accentForeground },
    buttonLabel: { fontSize: 14, fontWeight: "600", color: colors.foreground },
    pressed: { opacity: 0.8 },
    disabled: { opacity: 0.5 },
  }), [colors]);
}

export function ScreenBody({ styles, compact, children }: { styles: Styles; compact: boolean; children: ReactNode }) {
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={[styles.content, { padding: compact ? 16 : 24 }]}>{children}</View>
    </ScrollView>
  );
}

export function Button({ styles, label, onPress, disabled, primary, accessibilityLabel }: {
  styles: Styles;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, primary && styles.primary, pressed && styles.pressed, disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonLabel, primary && styles.primaryLabel]}>{label}</Text>
    </Pressable>
  );
}

export function formatMoney({ value, currency }: Money) {
  return `${value} ${currency}`;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function ErrorText({ styles, children }: { styles: Styles; children: string }) {
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite" selectable style={styles.text}>{children}</Text>;
}

const PREVIEW_CHARS = 4_000;
const PREVIEW_LINES = 30;

export function JsonBlock({ styles, label, value, preview = false }: {
  styles: Styles;
  label: string;
  value: unknown;
  preview?: boolean;
}) {
  const toast = useToast();
  const { json, visible } = useMemo(() => {
    const json = JSON.stringify(value, null, 2);
    if (!preview) return { json, visible: json };
    const visible = json.slice(0, PREVIEW_CHARS).split("\n", PREVIEW_LINES).join("\n");
    return { json, visible };
  }, [value, preview]);
  const truncated = visible.length < json.length;

  async function copy() {
    try {
      await copyText(json);
      toast.show(`Copied ${label.toLowerCase()}`, { variant: "success" });
    } catch {
      toast.error("Could not copy JSON to the clipboard.");
    }
  }

  return (
    <View style={styles.list}>
      <Text accessibilityRole="header" style={styles.heading}>{label}</Text>
      <Text selectable style={styles.code}>{visible}{truncated ? "\n…" : ""}</Text>
      {truncated && (
        <View style={styles.row}>
          <Text style={styles.muted}>Preview truncated.</Text>
          <Button styles={styles} label={`Copy full ${label.toLowerCase()}`} onPress={copy} />
        </View>
      )}
    </View>
  );
}
