export type FieldKind =
  | "text" | "email" | "tel" | "number" | "url" | "textarea" | "date"
  | "select" | "radio" | "checkbox" | "checkbox_group"
  | "combobox" | "multiselect" | "file" | "richtext" | "unknown";

export type FieldDescriptor = {
  id: string; label: string; helpText?: string; kind: FieldKind;
  required: boolean; options?: string[]; currentValue?: string;
  frameUrl: string; locatorHint: string; visible: boolean; step: number;
};
