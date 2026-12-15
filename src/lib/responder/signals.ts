// Phrases that change how a handoff works, matched in code so they don't depend on the AI.
// Used by the tool executor (both modes) and by the scripted responder.

// Possible emergencies skip identity verification. Specific phrases only, so a question
// like "what's my emergency room copay?" isn't treated as one.
const EMERGENCY =
  /\bchest (pain|pressure|tightness)\b|\bchest (is |really )*(hurts|hurting|tight)\b|\b(can't|cant|cannot|can not|can barely|trouble|difficulty|hard to) (breathe|breathing)\b|\bshort(ness)? of breath\b|\bhaving an? (stroke|heart attack|seizure)\b|\boverdos\w*|\btook too (many|much)\b|\bsuicid\w*|\b(kill|hurt|harm)(ing)? myself\b|\bend my life\b|\bunconscious\b|\bpassed out\b|\bwon't stop bleeding\b|\bbleeding (a lot|badly|heavily)\b|\bthroat is (closing|swelling)\b/i;

// The member won't or can't give their member ID / date of birth.
const DECLINED =
  /\b(don't|dont|do not|didn't) (have|know|remember|want|feel comfortable)\b|\b(can't|cant|cannot) (find|remember)\b|\brather not\b|\bwon't (give|share|tell)\b|\bnot (giving|sharing|comfortable)\b|\blost (it|my|the)\b|\bwithout (my|an|the) (id|card)\b|\bno (id|card)\b|\b(skip|decline|refuse)\b/i;

// Phones type curly apostrophes ("can’t"); treat them the same as straight ones.
function normalize(text: string): string {
  return text.replace(/[‘’]/g, "'");
}

export function soundsLikeEmergency(text: string): boolean {
  return EMERGENCY.test(normalize(text));
}

export function soundsLikeDecline(text: string): boolean {
  return DECLINED.test(normalize(text));
}
