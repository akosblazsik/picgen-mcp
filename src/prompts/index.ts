// MCP prompts that wrap common image-generation recipes.
//
// Each prompt builds a polished text-to-image prompt that the client can
// hand to generate_image (or to a model). They are deliberately compact
// templates rather than provider-specific magic strings.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    "photo_portrait",
    {
      title: "Photorealistic portrait",
      description: "Build a prompt for a photorealistic portrait of a subject.",
      argsSchema: {
        subject: z.string().describe("Who or what is the subject of the portrait."),
        mood: z.string().optional().describe("Optional mood, e.g. \"contemplative\", \"joyful\"."),
        lighting: z
          .string()
          .optional()
          .describe('Optional lighting, e.g. "soft window light", "golden hour".'),
      },
    },
    ({ subject, mood, lighting }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text:
              `Photorealistic portrait of ${subject}` +
              (mood ? `, ${mood} mood` : "") +
              (lighting ? `, ${lighting}` : "") +
              `. 85mm lens, shallow depth of field, sharp focus on eyes, ` +
              `realistic skin texture, subtle film grain, professional studio quality.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "product_shot",
    {
      title: "Product hero shot",
      description: "Build a prompt for a clean e-commerce product photo.",
      argsSchema: {
        product: z.string().describe("The product to photograph."),
        background: z
          .string()
          .optional()
          .describe('Background style, e.g. "white seamless", "marble surface".'),
        angle: z
          .string()
          .optional()
          .describe('Camera angle, e.g. "three-quarter", "top-down".'),
      },
    },
    ({ product, background, angle }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text:
              `Hero product photo of ${product}` +
              (background ? ` on ${background}` : " on a clean white seamless background") +
              (angle ? `, ${angle} angle` : ", three-quarter angle") +
              `. Soft diffused lighting, accurate color, sharp focus, ` +
              `subtle reflection, photorealistic, e-commerce ready, no text.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "logo_design",
    {
      title: "Logo design",
      description: "Build a prompt for a flat vector logo concept.",
      argsSchema: {
        brand: z.string().describe("Brand or product name the logo is for."),
        concept: z.string().describe("Visual concept or metaphor for the logo."),
        palette: z
          .string()
          .optional()
          .describe('Optional color palette, e.g. "navy and gold", "monochrome".'),
      },
    },
    ({ brand, concept, palette }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text:
              `Flat vector logo for "${brand}" depicting ${concept}` +
              (palette ? `, palette: ${palette}` : "") +
              `. Geometric, minimal, balanced negative space, ` +
              `centered composition on plain background, no text, no gradients, ` +
              `clean lines, scalable, suitable for an app icon.`,
          },
        },
      ],
    }),
  );
}
