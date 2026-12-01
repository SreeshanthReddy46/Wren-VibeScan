import React from "react";
import * as path from "path";
import { render } from "ink";
import { LiveMcpView } from "./LiveMcpView";
import { readRecentMcpEvents } from "../mcp/events";
import { ExitCode } from "../utils/exit-codes";

export async function startLiveMcpView(targetDir: string = "."): Promise<number> {
  const rootDir = path.resolve(targetDir);
  let events = readRecentMcpEvents(rootDir, 20);

  const instance = render(<LiveMcpView targetDir={rootDir} events={events} />);

  const timer = setInterval(() => {
    events = readRecentMcpEvents(rootDir, 20);
    instance.rerender(<LiveMcpView targetDir={rootDir} events={events} />);
  }, 500);

  return new Promise<number>((resolve) => {
    const cleanup = () => {
      clearInterval(timer);
      instance.unmount();
      resolve(ExitCode.SUCCESS);
    };
    process.once("SIGINT", cleanup);
    process.once("SIGTERM", cleanup);
  });
}
