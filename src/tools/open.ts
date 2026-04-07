// open_image MCP tool — opens a generated image in the host OS's default
// viewer. Spawns a detached child process and returns immediately so the
// MCP server is not blocked while the viewer runs.

import { spawn } from "node:child_process";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { assertImageFile } from "../util/validate.js";
import { wrapTool } from "./_wrap.js";

const inputShape = {
  imagePath: z.string().min(1).describe("Absolute path to the image to open."),
};

export interface OpenCommand {
  command: string;
  args: string[];
}

export function commandForPlatform(platform: NodeJS.Platform, path: string): OpenCommand {
  if (platform === "darwin") return { command: "open", args: [path] };
  if (platform === "win32") return { command: "cmd", args: ["/c", "start", "", path] };
  // Linux and friends.
  return { command: "xdg-open", args: [path] };
}

export type Spawner = (cmd: OpenCommand) => void;

const defaultSpawner: Spawner = ({ command, args }) => {
  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
};

export function registerOpenImage(
  server: McpServer,
  spawner: Spawner = defaultSpawner,
): void {
  server.registerTool(
    "open_image",
    {
      title: "Open image in viewer",
      description:
        "Open an image file in the host OS's default image viewer. " +
        "Detaches immediately and does not block.",
      inputSchema: inputShape,
    },
    wrapTool("open_image", async (args) => {
      await assertImageFile(args.imagePath, "imagePath");
      const cmd = commandForPlatform(process.platform, args.imagePath);
      spawner(cmd);
      return {
        content: [
          {
            type: "text",
            text: `Opened ${args.imagePath} via \`${cmd.command} ${cmd.args.join(" ")}\`.`,
          },
        ],
      };
    }),
  );
}
