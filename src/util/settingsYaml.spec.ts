import { getSettingsChanges, settingsToYaml } from "./settingsYaml";

describe("settingsToYaml", () => {
  it("wraps the sorted keys in a config map", () => {
    expect(settingsToYaml({ "user.b": "2", "core.a": "1" })).toBe(
      "config:\n  core.a: '1'\n  user.b: '2'\n",
    );
  });
});

describe("getSettingsChanges", () => {
  const current = {
    "core.https_address": ":8443",
    "logging.loki01.target.type": "loki",
    "user.foo": "bar",
  };

  it("returns nothing for an unchanged document", () => {
    expect(getSettingsChanges(current, settingsToYaml(current))).toEqual({});
  });

  it("returns added, changed and removed keys", () => {
    const yaml = `config:
  core.https_address: :8443
  logging.loki01.target.type: syslog
  logging.loki01.target.retry: 5
`;
    expect(getSettingsChanges(current, yaml)).toEqual({
      "logging.loki01.target.type": "syslog",
      "logging.loki01.target.retry": "5",
      "user.foo": "",
    });
  });

  it("keeps unquoted numbers and booleans as typed", () => {
    const yaml = `config:
  user.version: 1.10
  user.id: 12345678901234567890
  user.flag: true
`;
    expect(getSettingsChanges({}, yaml)).toEqual({
      "user.version": "1.10",
      "user.id": "12345678901234567890",
      "user.flag": "true",
    });
  });

  it("only returns what differs from the config it is given", () => {
    const yaml = settingsToYaml({ ...current, "user.foo": "baz" });
    const base = { ...current };
    expect(getSettingsChanges(base, yaml)).toEqual({ "user.foo": "baz" });
  });

  it("treats an empty value as a removal", () => {
    expect(
      getSettingsChanges({ "user.foo": "bar" }, "config:\n  user.foo:"),
    ).toEqual({
      "user.foo": "",
    });
  });

  it("clears everything for an empty config", () => {
    expect(getSettingsChanges({ "user.foo": "bar" }, "config: {}")).toEqual({
      "user.foo": "",
    });
  });

  it("rejects other top level keys", () => {
    expect(() => getSettingsChanges(current, "user.foo: bar")).toThrow();
  });

  it("rejects nested values", () => {
    expect(() =>
      getSettingsChanges(current, "config:\n  user.foo:\n    a: b"),
    ).toThrow();
  });
});
