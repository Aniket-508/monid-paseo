import { TextInput } from "@getpaseo/plugin/client/ui";
import { useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  buildFormToolInput, rawToolInputToFields, type ToolFieldDrafts, type ToolInputField, type ToolInputModel,
} from "../shared/tool-input";
import { Button, ErrorText, type Theme } from "./ui";

type Styles = ComponentProps<typeof Button>["styles"];
type ControlValue = string | number | boolean | null;
export type ToolInputDraft =
  | { mode: "fields"; model: ToolInputModel; fields: ToolFieldDrafts }
  | { mode: "raw"; model: ToolInputModel | null; text: string };

const sectionLabels = { body: "Body", queryParams: "Query parameters", pathParams: "Path parameters" };
const formStyles = StyleSheet.create({
  header: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  group: { borderTopWidth: 1, paddingTop: 12, gap: 12 },
  field: { gap: 5 },
  label: { fontWeight: "600" },
  choice: { maxWidth: "100%" },
});

export function ToolInputForm({ draft, onChange, schemaReported, disabled, theme, styles }: {
  draft: ToolInputDraft;
  onChange: (draft: ToolInputDraft) => void;
  schemaReported: boolean;
  disabled: boolean;
  theme: Theme;
  styles: Styles;
}) {
  const [switchError, setSwitchError] = useState<string | null>(null);
  const { model, mode } = draft;
  const { colors } = theme;

  function change(next: ToolInputDraft) {
    setSwitchError(null);
    onChange(next);
  }

  function switchMode() {
    if (draft.mode === "fields") {
      const converted = buildFormToolInput(draft.model, draft.fields, "convert");
      if (converted.ok) change({ mode: "raw", model: draft.model, text: JSON.stringify(converted.value, null, 2) });
      else setSwitchError(`Fix or clear the field before switching to JSON. ${converted.error}`);
    } else if (draft.model) {
      const converted = rawToolInputToFields(draft.model, draft.text);
      if (converted.ok) change({ mode: "fields", model: draft.model, fields: converted.value });
      else setSwitchError(`Your JSON is unchanged. ${converted.error}`);
    }
  }

  return (
    <>
      <View style={formStyles.header}>
        <Text accessibilityRole="header" style={styles.heading}>Run input</Text>
        {model && <Button styles={styles} label={mode === "fields" ? "Edit raw JSON" : "Use form"} disabled={disabled} onPress={switchMode} />}
      </View>
      {switchError && <ErrorText styles={styles}>{switchError}</ErrorText>}
      {draft.mode === "raw" ? (
        <>
          {!model && (
            <Text style={styles.muted}>
              {schemaReported ? "This schema can't be shown as a form. Use raw JSON." : "No input schema was reported."}
            </Text>
          )}
          <Text style={styles.muted}>{"Use body, queryParams or pathParams objects, or {} for no input."}</Text>
          <TextInput
            accessibilityLabel="Run input (JSON)"
            style={[styles.input, styles.editor]}
            value={draft.text}
            onChangeText={(text) => change({ ...draft, text })}
            editable={!disabled}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
          />
        </>
      ) : (
        draft.model.map(({ location, fields }) => fields.length > 0 && (
          <View key={location} style={[formStyles.group, { borderTopColor: colors.border }]}>
            <Text accessibilityRole="header" style={styles.heading}>{sectionLabels[location]}</Text>
            {fields.map((field) => (
              <FieldControl
                key={field.name}
                field={field}
                value={draft.fields[location]?.get(field.name)}
                groupLabel={sectionLabels[location]}
                theme={theme}
                styles={styles}
                disabled={disabled}
                onChange={(value) => {
                  const entries = new Map(draft.fields[location]);
                  if (value === undefined) entries.delete(field.name);
                  else entries.set(field.name, value);
                  const next = { ...draft.fields };
                  if (entries.size) next[location] = entries;
                  else delete next[location];
                  change({ ...draft, fields: next });
                }}
              />
            ))}
          </View>
        ))
      )}
    </>
  );
}

function FieldControl({ field, value, groupLabel, theme, styles, disabled, onChange }: {
  field: ToolInputField;
  value: ControlValue | undefined;
  groupLabel: string;
  theme: Theme;
  styles: Styles;
  disabled: boolean;
  onChange: (value: ControlValue | undefined) => void;
}) {
  const label = field.title?.trim() || field.name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim()
    .replace(/^./u, (first) => first.toUpperCase()) || field.name || "Unnamed field";
  const requirement = field.required ? "Required" : "Optional";
  const accessibilityLabel = `${label}, ${requirement.toLowerCase()}, ${groupLabel}`;
  return (
    <View style={formStyles.field}>
      <View style={styles.row}>
        <Text style={[styles.text, formStyles.label]}>{label}</Text>
        <Text style={styles.muted}>{requirement}</Text>
      </View>
      {field.description ? <Text style={styles.muted}>{field.description}</Text> : null}
      {field.kind === "choice" ? (
        <View style={styles.row}>
          {(field.required ? field.options : [undefined, ...field.options]).map((option, index) => {
            const optionLabel = option === undefined ? "Not set"
              : option === true ? "True" : option === false ? "False"
              : option === "" ? '""' : String(option);
            const selected = option === value;
            return (
              <Pressable
                key={index}
                accessibilityRole="radio"
                accessibilityLabel={`${accessibilityLabel}: ${optionLabel}`}
                accessibilityState={{ checked: selected, disabled }}
                disabled={disabled}
                onPress={() => onChange(option)}
                style={({ pressed }) => [
                  styles.button, formStyles.choice, selected && styles.primary, pressed && styles.pressed, disabled && styles.disabled,
                ]}
              >
                <Text numberOfLines={2} style={[styles.buttonLabel, selected && styles.primaryLabel]}>{optionLabel}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <TextInput
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={field.description}
          style={styles.input}
          placeholder={field.kind === "number" ? (field.integer ? "Whole number" : "Number") : undefined}
          placeholderTextColor={theme.colors.foregroundMuted}
          value={typeof value === "string" ? value : ""}
          onChangeText={(text) => onChange(text === "" ? undefined : text)}
          editable={!disabled}
          inputMode={field.kind === "number" && field.min !== undefined && field.min >= 0 ? (field.integer ? "numeric" : "decimal") : undefined}
          autoCapitalize="none"
          autoCorrect={false}
        />
      )}
    </View>
  );
}
