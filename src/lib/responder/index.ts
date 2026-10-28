// The one place that decides which responder generates Nova's replies.
// Today: always the scripted responder (demo mode).
// Next step: use the Claude responder when ANTHROPIC_API_KEY is set, and fall back
// to the scripted responder if the API errors — so a live demo never dies on stage.
import { scriptedResponder } from "./scripted";
import type { Responder } from "./types";

export function getResponder(): Responder {
  return scriptedResponder;
}
