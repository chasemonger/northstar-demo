// POST /api/agent/snapshot — member snapshots for the agent desktop (no AI, no cost).
// Body: { memberIds: string[] } → { snapshots: { [memberId]: MemberSnapshot } }
import { buildSnapshot } from "@/lib/agent-assist/snapshot";
import type { MemberSnapshot } from "@/lib/agent-assist/types";

const MAX_IDS = 50;

export async function POST(request: Request) {
  let memberIds: unknown;
  try {
    ({ memberIds } = await request.json());
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  if (!Array.isArray(memberIds) || memberIds.length > MAX_IDS || !memberIds.every((id) => typeof id === "string")) {
    return Response.json({ error: `memberIds must be a list of up to ${MAX_IDS} strings.` }, { status: 400 });
  }

  const snapshots: Record<string, MemberSnapshot> = {};
  for (const id of memberIds as string[]) {
    const snapshot = buildSnapshot(id);
    if (snapshot) snapshots[id] = snapshot;
  }
  return Response.json({ snapshots });
}
