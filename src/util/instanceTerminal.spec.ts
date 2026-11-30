import { withShellEnvironment } from "util/instanceTerminal";
import type { TerminalConnectPayload } from "types/terminal";

const payload = (
  command: string,
  environment: TerminalConnectPayload["environment"] = [],
): TerminalConnectPayload => ({ command, environment, user: 0, group: 0 });

const shellOf = (result: TerminalConnectPayload) =>
  result.environment.find((variable) => variable.key === "SHELL")?.value;

describe("withShellEnvironment", () => {
  it("resolves a bare shell name under /bin", () => {
    expect(shellOf(withShellEnvironment(payload("bash")))).toBe("/bin/bash");
    expect(shellOf(withShellEnvironment(payload("zsh -l")))).toBe("/bin/zsh");
  });

  it("keeps an absolute shell path", () => {
    expect(shellOf(withShellEnvironment(payload("/usr/bin/fish")))).toBe(
      "/usr/bin/fish",
    );
  });

  it("skips commands that are not shells", () => {
    expect(shellOf(withShellEnvironment(payload("htop")))).toBeUndefined();
    expect(
      shellOf(withShellEnvironment(payload("su - ubuntu"))),
    ).toBeUndefined();
  });

  it("keeps a SHELL the user set", () => {
    const result = withShellEnvironment(
      payload("bash", [{ key: "SHELL", value: "/usr/local/bin/bash" }]),
    );
    expect(result.environment).toEqual([
      { key: "SHELL", value: "/usr/local/bin/bash" },
    ]);
  });

  it("does not modify the given payload", () => {
    const original = payload("bash", [{ key: "TERM", value: "xterm" }]);
    withShellEnvironment(original);
    expect(original.environment).toEqual([{ key: "TERM", value: "xterm" }]);
  });
});
