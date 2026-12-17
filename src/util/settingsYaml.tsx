import type { LxdConfigPair } from "types/config";
import { FAILSAFE_SCHEMA, load as loadYaml } from "js-yaml";
import { objectToYaml } from "util/yaml";

const isMap = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

export const settingsToYaml = (config: LxdConfigPair): string => {
  const sorted: LxdConfigPair = {};
  for (const key of Object.keys(config).sort()) {
    sorted[key] = config[key];
  }

  return objectToYaml({ config: sorted });
};

// Returns the keys to send to the server, removed keys get an empty value.
export const getSettingsChanges = (
  current: LxdConfigPair,
  yaml: string,
): LxdConfigPair => {
  // The failsafe schema keeps every value as the text that was typed.
  const text = yaml.trim();
  const parsed: unknown = text
    ? loadYaml(text, { schema: FAILSAFE_SCHEMA })
    : {};
  if (!isMap(parsed)) {
    throw new Error("Expected a config map");
  }

  const unknownKey = Object.keys(parsed).find((key) => key !== "config");
  if (unknownKey) {
    throw new Error(`Unexpected key "${unknownKey}", only config can be set`);
  }

  const config: unknown = parsed.config || {};
  if (!isMap(config)) {
    throw new Error("Expected config to be a map");
  }

  const changes: LxdConfigPair = {};
  for (const [key, raw] of Object.entries(config)) {
    if (typeof raw !== "string") {
      throw new Error(`Value of "${key}" must be a string`);
    }

    if (raw !== (current[key] ?? "")) {
      changes[key] = raw;
    }
  }

  for (const key of Object.keys(current)) {
    if (!(key in config)) {
      changes[key] = "";
    }
  }

  return changes;
};
